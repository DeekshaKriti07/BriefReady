import {describe,expect,it} from 'vitest';
import {selectPackId} from '../../src/engine/select-pack';

describe('automatic rule-pack selection',()=>{
  it.each(['website','WEB SITE','webpage','web page','build https://example.com','website build'])('selects Website from explicit web-project wording: %s',source=>{
    expect(selectPackId(source)).toBe('website');
  });

  it.each(['plan a webinar','prepare a mobile app','write a brochure'])('falls back conservatively without substring guessing: %s',source=>{
    expect(selectPackId(source)).toBe('general');
  });
});
