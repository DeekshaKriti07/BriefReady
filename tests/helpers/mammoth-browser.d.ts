// Type declaration for Mammoth's browser bundle used across both Vite and Vitest (Node).
declare module 'mammoth/mammoth.browser.js' {
  const mammothBrowser: typeof import('mammoth');
  export default mammothBrowser;
}
