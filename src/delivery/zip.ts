export const ZIP_LIMITS = {
  maxCompressedBytes: 25 * 1024 * 1024, // 25 MB
  maxDecompressedBytes: 200 * 1024 * 1024, // 200 MB
  maxEntryCount: 2000,
  maxPathDepth: 12,
  maxFileBytes: 15 * 1024 * 1024, // 15 MB per file
  maxCompressionRatio: 100,
} as const;

export interface ZipEntryRecord {
  path: string;
  compressedSize: number;
  uncompressedSize: number;
  compressionMethod: number;
  localHeaderOffset: number;
  isDirectory: boolean;
  isSymlink: boolean;
}

export interface ParsedZipArchive {
  entries: Map<string, Uint8Array>;
  paths: string[];
  totalCompressedBytes: number;
  totalDecompressedBytes: number;
}

export type EntryPointSelection =
  | { kind: 'selected'; path: string; candidates: string[] }
  | { kind: 'ambiguous'; candidates: string[]; reason: string }
  | { kind: 'none'; candidates: string[]; reason: string };

const EOCD_SIG = 0x06054b50;
const CEN_SIG = 0x02014b50;
const LOC_SIG = 0x04034b50;

function readUint16(view: DataView, offset: number): number {
  return view.getUint16(offset, true);
}

function readUint32(view: DataView, offset: number): number {
  return view.getUint32(offset, true);
}

/**
 * Validates a zip entry path against INV-3 (path traversal, absolute paths,
 * null bytes, depth limits). Rejects the whole archive on any violation.
 */
export function validateZipEntryPath(rawName: string): string {
  if (rawName.includes('\0')) {
    throw new Error(`Archive rejected: entry "${rawName.replace(/\0/g, '\\0')}" contains a null byte.`);
  }
  const normalized = rawName.replace(/\\/g, '/');
  if (normalized.startsWith('/') || /^[a-zA-Z]:/.test(normalized)) {
    throw new Error(`Archive rejected: entry "${rawName}" uses an absolute path.`);
  }
  const parts = normalized.split('/').filter(Boolean);
  for (const part of parts) {
    if (part === '..' || part === '.') {
      throw new Error(`Archive rejected: entry "${rawName}" escapes the virtual root.`);
    }
  }
  if (parts.length > ZIP_LIMITS.maxPathDepth) {
    throw new Error(
      `Archive rejected: entry "${rawName}" exceeds maximum path depth (${ZIP_LIMITS.maxPathDepth}).`,
    );
  }
  return parts.join('/');
}

/**
 * Streaming-first Central Directory inspection (INV-2 & INV-3) before
 * decompressing any entry payload.
 */
export function inspectZipDirectory(bytes: Uint8Array): ZipEntryRecord[] {
  if (bytes.byteLength > ZIP_LIMITS.maxCompressedBytes) {
    throw new Error(
      `Archive rejected: compressed size exceeds ${Math.round(ZIP_LIMITS.maxCompressedBytes / (1024 * 1024))}MB cap.`,
    );
  }
  if (bytes.byteLength < 22) {
    throw new Error('Archive rejected: file is too small to be a valid ZIP archive.');
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const searchStart = Math.max(0, bytes.byteLength - 65557);
  let eocdOffset = -1;
  for (let i = bytes.byteLength - 22; i >= searchStart; i--) {
    if (readUint32(view, i) === EOCD_SIG) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) {
    throw new Error('Archive rejected: End of Central Directory record not found.');
  }

  const totalEntries = readUint16(view, eocdOffset + 10);
  const cdSize = readUint32(view, eocdOffset + 12);
  const cdOffset = readUint32(view, eocdOffset + 16);

  if (totalEntries > ZIP_LIMITS.maxEntryCount) {
    throw new Error(
      `Archive rejected: entry count (${totalEntries}) exceeds ${ZIP_LIMITS.maxEntryCount} limit.`,
    );
  }
  if (cdOffset + cdSize > eocdOffset) {
    throw new Error('Archive rejected: Central Directory extends past end of archive.');
  }

  const decoder = new TextDecoder('utf-8', { fatal: false });
  const records: ZipEntryRecord[] = [];
  let cursor = cdOffset;
  let totalUncompressed = 0;

  for (let idx = 0; idx < totalEntries; idx++) {
    if (cursor + 46 > bytes.byteLength || readUint32(view, cursor) !== CEN_SIG) {
      throw new Error('Archive rejected: corrupt Central Directory header.');
    }
    const versionMadeBy = readUint16(view, cursor + 4);
    const compressionMethod = readUint16(view, cursor + 10);
    const compressedSize = readUint32(view, cursor + 20);
    const uncompressedSize = readUint32(view, cursor + 24);
    const nameLen = readUint16(view, cursor + 28);
    const extraLen = readUint16(view, cursor + 30);
    const commentLen = readUint16(view, cursor + 32);
    const externalAttr = readUint32(view, cursor + 38);
    const localHeaderOffset = readUint32(view, cursor + 42);

    const nameStart = cursor + 46;
    const nameEnd = nameStart + nameLen;
    if (nameEnd + extraLen + commentLen > bytes.byteLength) {
      throw new Error('Archive rejected: truncated Central Directory entry.');
    }

    const rawName = decoder.decode(bytes.subarray(nameStart, nameEnd));
    const isDirectory = rawName.endsWith('/');
    const creatorOs = versionMadeBy >> 8;
    const unixMode = (externalAttr >>> 16) & 0o170000;
    const isSymlink = (creatorOs === 3 || creatorOs === 19) && unixMode === 0o120000;
    if (isSymlink) {
      throw new Error(`Archive rejected: symlink entry "${rawName}" is not permitted.`);
    }

    const cleanPath = validateZipEntryPath(rawName);
    if (
      uncompressedSize > 1024 * 1024 &&
      (compressedSize === 0 || uncompressedSize / compressedSize > ZIP_LIMITS.maxCompressionRatio)
    ) {
      throw new Error(
        `Archive rejected: suspicious compression ratio on "${rawName}" (zip-bomb guard).`,
      );
    }

    if (uncompressedSize > ZIP_LIMITS.maxFileBytes) {
      throw new Error(
        `Archive rejected: entry "${rawName}" exceeds ${Math.round(ZIP_LIMITS.maxFileBytes / (1024 * 1024))}MB per-file cap.`,
      );
    }

    totalUncompressed += uncompressedSize;
    if (totalUncompressed > ZIP_LIMITS.maxDecompressedBytes) {
      throw new Error(
        `Archive rejected: decompressed size exceeds ${Math.round(ZIP_LIMITS.maxDecompressedBytes / (1024 * 1024))}MB cap.`,
      );
    }

    if (!isDirectory && cleanPath) {
      records.push({
        path: cleanPath,
        compressedSize,
        uncompressedSize,
        compressionMethod,
        localHeaderOffset,
        isDirectory,
        isSymlink,
      });
    }
    cursor = nameEnd + extraLen + commentLen;
  }

  return records;
}

async function inflateRawBounded(
  compressed: Uint8Array,
  maxBytes: number,
  entryPath: string,
): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('Archive rejected: DecompressionStream is unavailable in this environment.');
  }
  const copy = new Uint8Array(compressed.byteLength);
  copy.set(compressed);
  const stream = new Blob([copy]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        throw new Error(
          `Archive rejected: entry "${entryPath}" decompressed payload exceeded ${maxBytes} byte cap.`,
        );
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

/**
 * Parses and decompresses a ZIP archive safely into an in-memory map (INV-2, INV-3, INV-8).
 */
export async function parseZipArchive(bytes: Uint8Array): Promise<ParsedZipArchive> {
  const records = inspectZipDirectory(bytes);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const entries = new Map<string, Uint8Array>();
  let totalDecompressedBytes = 0;

  for (const record of records) {
    const loc = record.localHeaderOffset;
    if (loc + 30 > bytes.byteLength || readUint32(view, loc) !== LOC_SIG) {
      throw new Error(`Archive rejected: invalid local header for "${record.path}".`);
    }
    const nameLen = readUint16(view, loc + 26);
    const extraLen = readUint16(view, loc + 28);
    const dataStart = loc + 30 + nameLen + extraLen;
    const dataEnd = dataStart + record.compressedSize;
    if (dataEnd > bytes.byteLength) {
      throw new Error(`Archive rejected: truncated payload for "${record.path}".`);
    }

    const slice = bytes.subarray(dataStart, dataEnd);
    let payload: Uint8Array;
    if (record.compressionMethod === 0) {
      payload = new Uint8Array(slice);
    } else if (record.compressionMethod === 8) {
      const entryCap = Math.min(
        ZIP_LIMITS.maxFileBytes,
        ZIP_LIMITS.maxDecompressedBytes - totalDecompressedBytes,
      );
      payload = await inflateRawBounded(slice, entryCap, record.path);
    } else {
      throw new Error(
        `Archive rejected: unsupported compression method (${record.compressionMethod}) on "${record.path}".`,
      );
    }

    totalDecompressedBytes += payload.byteLength;
    if (totalDecompressedBytes > ZIP_LIMITS.maxDecompressedBytes) {
      throw new Error('Archive rejected: decompressed size exceeds 200MB cap.');
    }
    entries.set(record.path, payload);
  }

  return {
    entries,
    paths: records.map(r => r.path),
    totalCompressedBytes: bytes.byteLength,
    totalDecompressedBytes,
  };
}

/**
 * Deterministic entry-point selection (INV-4).
 * Never silently guesses when multiple index.html candidates or case-collisions exist.
 */
export function selectEntryPoint(paths: readonly string[]): EntryPointSelection {
  const htmlFiles = paths.filter(p => /\.(html?)$/i.test(p)).sort((a, b) => a.localeCompare(b));
  if (!htmlFiles.length) {
    return {
      kind: 'none',
      candidates: [],
      reason: 'No HTML files were found in this archive.',
    };
  }

  // Case-collision check (e.g. Index.html + index.html)
  const lowerMap = new Map<string, string[]>();
  for (const p of htmlFiles) {
    const key = p.toLowerCase();
    const list = lowerMap.get(key) ?? [];
    list.push(p);
    lowerMap.set(key, list);
  }
  for (const [, group] of lowerMap) {
    if (group.length > 1) {
      return {
        kind: 'ambiguous',
        candidates: group,
        reason: `Case collision between ${group.join(' and ')}. Choose which entry file to render.`,
      };
    }
  }

  const indexCandidates = htmlFiles.filter(p => /(^|\/)index\.html?$/i.test(p));
  if (indexCandidates.length === 1) {
    return { kind: 'selected', path: indexCandidates[0]!, candidates: htmlFiles };
  }
  if (indexCandidates.length > 1) {
    return {
      kind: 'ambiguous',
      candidates: indexCandidates,
      reason: `Multiple index files found (${indexCandidates.join(', ')}). Choose which entry point to verify.`,
    };
  }

  if (htmlFiles.length === 1) {
    return { kind: 'selected', path: htmlFiles[0]!, candidates: htmlFiles };
  }

  return {
    kind: 'ambiguous',
    candidates: htmlFiles,
    reason: 'No index.html found; multiple HTML pages exist. Choose an entry page.',
  };
}
