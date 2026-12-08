import { describe, expect, it } from 'vitest';
import { AUTO_TAG_COLORS } from '../../../src/features/tag-colors/constants';
import { getAutoTagColor } from '../../../src/features/tag-colors/getAutoTagColor';

describe('getAutoTagColor', () => {
	it('gives a tag a stable color, the same after a restart', () => {
		expect(getAutoTagColor('foo')).toBe('purple');
		expect(getAutoTagColor('bar')).toBe('red');
		expect(getAutoTagColor('baz')).toBe('pink');
		expect(getAutoTagColor('work')).toBe('yellow');
	});

	it('ignores the case and the leading #', () => {
		expect(getAutoTagColor('#Foo')).toBe(getAutoTagColor('foo'));
		expect(getAutoTagColor('FOO')).toBe(getAutoTagColor('foo'));
	});

	it('reaches every generated color', () => {
		const colors = new Set(Array.from({ length: 200 }, (_, index) => getAutoTagColor(`tag${index}`)));
		expect([...colors].sort()).toEqual([...AUTO_TAG_COLORS].sort());
	});
});
