import {describe,it,expect} from 'vitest';
import {buildIdentityLabel} from '../../src/ui/build-identity';
describe('core-only build identity',()=>{
 it('labels the sole retained artifact explicitly',()=>expect(buildIdentityLabel()).toBe('BUILD: JUDGING'));
});
