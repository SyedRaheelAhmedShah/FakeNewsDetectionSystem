import {tokens,space,font,radius,dimension} from '../front-end/src/theme/tokens';
test('base scales use centralized tokens',()=>{expect(space(16)).toBe(tokens.spacing.md);expect(font(14)).toBe(tokens.type.body);expect(radius(14)).toBe(tokens.radius.md);expect(dimension(48)).toBe(tokens.touch);});
