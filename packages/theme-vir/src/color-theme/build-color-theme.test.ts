import {assert, assertWrap} from '@augment-vir/assert';
import {getEnumValues, getObjectTypedEntries} from '@augment-vir/common';
import {assertSnapshot, describe, it} from '@augment-vir/test';
import {ContrastLevelName, calculateContrast} from '@electrovir/color';
import {css, unsafeCSS} from 'element-vir';
import {defineCssVars} from 'lit-css-vars';
import {buildColorTheme} from './build-color-theme.js';

const colorPalette = defineCssVars({
    'vira-red-100': '#FFF6F5',
    'vira-red-150': '#FFEDEB',
    'vira-red-200': '#FFE4E1',
    'vira-red-250': '#FFDCD8',
    'vira-red-300': '#FFD1CB',
    'vira-red-350': '#FFC1B8',
    'vira-red-400': '#FFA79B',
    'vira-red-450': '#FF8274',
    'vira-red-500': '#FF564A',
    'vira-red-550': '#F43A32',
    'vira-red-600': '#E2322C',
    'vira-red-650': '#D02C27',
    'vira-red-700': '#BB2520',
    'vira-red-750': '#9E231D',
    'vira-red-800': '#82211A',
    'vira-red-850': '#701A13',
    'vira-red-900': '#611710',
    'vira-red-950': '#52140D',
    'vira-red-1000': '#43130D',
});

describe(buildColorTheme.name, () => {
    it('defines a theme', async (testContext) => {
        const theme = buildColorTheme(colorPalette);

        assert.deepEquals(theme.darkOverride.asTheme.colors['vir-red-behind-bg-body'], {
            background: {
                default: 'var(--vira-red-300, #FFD1CB)',
                name: unsafeCSS('--vir-red-behind-bg-body-bg'),
                syntax: '*',
                value: css`var(${unsafeCSS('--vir-red-behind-bg-body-bg')}, ${colorPalette['vira-red-300'].value})`,
            },
            foreground: {
                default: 'var(--vir-default-bg, black)',
                name: unsafeCSS('--vir-red-behind-bg-body-fg'),
                syntax: '*',
                value: css`var(${unsafeCSS('--vir-red-behind-bg-body-fg')}, ${unsafeCSS('var(--vir-default-bg, black)')})`,
            },
            init: {
                background: colorPalette['vira-red-300'].value,
                foreground: {
                    refDefaultBackground: true,
                },
            },
            name: 'vir-red-behind-bg-body',
        });

        await assertSnapshot(testContext, theme);
    });

    it('keeps the extreme pairs apart from their neighbors', () => {
        const theme = buildColorTheme(colorPalette);
        const collisions = [
            theme.defaultLight.colors,
            theme.darkOverride.asTheme.colors,
        ].flatMap((colors) => {
            return getObjectTypedEntries(colors)
                .filter(([name]) => /-(highest|lowest)-contrast$/.test(name))
                .filter(
                    ([
                        name,
                        color,
                    ]) => {
                        const neighborName = name
                            .replace(/highest-contrast$/, 'small-body')
                            .replace(
                                /lowest-contrast$/,
                                'invisible',
                            ) satisfies string as typeof name;

                        return (
                            JSON.stringify(colors[neighborName]?.init) ===
                            JSON.stringify(color.init)
                        );
                    },
                )
                .map(([name]) => name);
        });

        assert.isEmpty(collisions);
    });

    it('keeps on-self backgrounds lighter than their text in light mode and darker in dark mode', () => {
        const theme = buildColorTheme(colorPalette);
        function findStep(value: unknown) {
            return Number(String(value).match(/vira-red-(\d+)/)?.[1]);
        }
        const wrongSide = [
            {
                colors: theme.defaultLight.colors,
                isDarkMode: false,
            },
            {
                colors: theme.darkOverride.asTheme.colors,
                isDarkMode: true,
            },
        ].flatMap(({colors, isDarkMode}) => {
            return getObjectTypedEntries(colors)
                .filter(([name]) => name.includes('-on-self-'))
                .filter(
                    ([
                        ,
                        color,
                    ]) => {
                        const foregroundStep = findStep(color.init.foreground);
                        const backgroundStep = findStep(color.init.background);

                        return !(isDarkMode
                            ? backgroundStep > foregroundStep
                            : backgroundStep < foregroundStep);
                    },
                )
                .map(([name]) => name);
        });

        assert.isEmpty(wrongSide);
    });

    it('measures contrast against the given page colors', () => {
        const lightTheme = {
            background: '#FAFAFA',
            foreground: '#202020',
        };
        const darkTheme = {
            background: '#1E1E1E',
            foreground: '#EBEBEB',
        };
        const theme = buildColorTheme(colorPalette, {
            defaultTheme: lightTheme,
            darkTheme,
        });

        assert.deepEquals(
            {
                light: theme.defaultLight.init.default,
                dark: theme.darkOverride.asTheme.init.default,
            },
            {
                light: {
                    ...lightTheme,
                    prefix: 'vir',
                },
                dark: {
                    ...darkTheme,
                    prefix: 'vir',
                },
            },
        );

        const levelNames: ReadonlyArray<string> = getEnumValues(ContrastLevelName);
        const outOfLevel = [
            {
                colors: theme.defaultLight.colors,
                pageColors: lightTheme,
            },
            {
                colors: theme.darkOverride.asTheme.colors,
                pageColors: darkTheme,
            },
        ].flatMap(({colors, pageColors}) => {
            return getObjectTypedEntries(colors).filter(
                ([
                    name,
                    color,
                ]) => {
                    const match = name.match(/-(behind-bg|behind-fg|foreground)-([a-z-]+)$/);
                    const level = match?.[2];
                    if (!level || !levelNames.includes(level)) {
                        return false;
                    }
                    const fixedColor =
                        match[1] === 'behind-fg' ? pageColors.foreground : pageColors.background;
                    const paletteSide = match[1] === 'foreground' ? 'foreground' : 'background';
                    const paletteColor = color[paletteSide].default.match(/#[0-9A-Fa-f]{6}/)?.[0];
                    const contrast = calculateContrast(
                        paletteSide === 'foreground'
                            ? {
                                  foreground: assertWrap.isDefined(paletteColor),
                                  background: fixedColor,
                              }
                            : {
                                  foreground: fixedColor,
                                  background: assertWrap.isDefined(paletteColor),
                              },
                    );

                    return contrast.contrastLevel.name !== level;
                },
            );
        });

        assert.isEmpty(outOfLevel.map(([name]) => name));
    });

    it('uses the given on-self foreground step', () => {
        const theme = buildColorTheme(colorPalette, {
            onSelfForegroundSteps: {
                red: {
                    light: 800,
                },
            },
        });

        assert.deepEquals(theme.defaultLight.colors['vir-red-on-self-non-body']?.init, {
            foreground: colorPalette['vira-red-800'].value,
            background: colorPalette['vira-red-300'].value,
        });
    });
});
