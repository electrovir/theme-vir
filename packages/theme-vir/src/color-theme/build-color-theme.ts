import {assert, assertWrap, check} from '@augment-vir/assert';
import {
    arrayToObject,
    crossProduct,
    filterMap,
    getEnumValues,
    getOrSet,
    log,
    mapObjectValues,
    removeDuplicates,
    stringify,
    type PartialWithUndefined,
    type RequiredAndNotNull,
} from '@augment-vir/common';
import {
    ContrastLevelName,
    calculateContrast,
    contrastLevelLabel,
    contrastLevelNameMap,
    orderedContrastLevelNames,
} from '@electrovir/color';
import {type CssVarDefinitions, type CssVarName, type SingleCssVarDefinition} from 'lit-css-vars';
import {type ColorInit, type ColorInitValue} from './color-theme-init.js';
import {defineColorThemeOverride} from './color-theme-override.js';
import {
    defineColorTheme,
    noRefColorInitToString,
    type DefaultColorThemeInit,
    type NoRefColorInit,
} from './color-theme.js';

/** @category Internal */
export type ColorPaletteVars = CssVarDefinitions<Record<`${string}-${string}-${number}`, any>>;

/** @category Internal */
export type PaletteColor = {
    suffix: string | undefined;
    prefix: string;
    colorName: string;
    definition: SingleCssVarDefinition;
    cssVarName: string;
};

/** @category Internal */
export type ColorGroups = Record<string, PaletteColor[]>;

/**
 * Black and white color values.
 *
 * @category Internal
 */
export const defaultOmittedColorGroupColorValues = [
    '#000000',
    '#ffffff',
    '#000',
    '#fff',
    'white',
    'black',
];

/** @category Internal */
export function groupColors(
    colors: Readonly<ColorPaletteVars>,
    /**
     * Color values to omit from the grouping. Defaults to
     * {@link defaultOmittedColorGroupColorValues}.
     *
     * @default defaultOmittedColorGroupColorValues
     */
    omittedColorValues: ReadonlyArray<string> = defaultOmittedColorGroupColorValues,
): ColorGroups {
    const colorGroups: ColorGroups = {};

    Object.values(colors).forEach((color) => {
        if (omittedColorValues.includes(color.default)) {
            return;
        }
        const paletteColor = extractPaletteColor(color);

        getOrSet(colorGroups, paletteColor.colorName, () => []).push(paletteColor);
    });

    return colorGroups;
}

/** @category Internal */
export function extractPaletteColor(color: Readonly<SingleCssVarDefinition>): PaletteColor {
    const split = String(color.name).replace(/^-+/, '').split('-');
    const suffix = split.length > 2 ? split.at(-1) : undefined;
    const prefix = assertWrap.isTruthy(split[0]);
    // eslint-disable-next-line sonarjs/argument-type
    const colorName = split.slice(1, suffix ? -1 : undefined).join('-');

    return {
        suffix,
        prefix,
        colorName,
        definition: color,
        cssVarName: String(color.name),
    };
}

/** @category Internal */
export function extractParam<const T extends PropertyKey>(
    possibleParams: ReadonlyArray<PropertyKey> | Readonly<Record<PropertyKey, boolean>>,
    {
        mapFrom,
        mapTo,
    }: Readonly<
        PartialWithUndefined<{
            mapTo: Record<string, T>;
            mapFrom: Record<T, any>;
        }>
    >,
): T[] {
    if (check.isArray(possibleParams)) {
        return removeDuplicates(
            possibleParams.map((param): T => {
                if (mapFrom && check.isKeyOf(param, mapFrom)) {
                    return param;
                } else if (mapTo && check.isKeyOf(param, mapTo) && mapTo[param] != undefined) {
                    return mapTo[param];
                } else {
                    throw new Error(`Unknown font weight: ${String(param)}`);
                }
            }),
        );
    } else {
        return extractParam(
            filterMap(
                Object.entries(possibleParams),
                ([
                    name,
                    enabled,
                ]) => {
                    if (enabled) {
                        /**
                         * This cast is okay because the recursive case (handling an array) will
                         * guard against bas names or weights.
                         */
                        return name;
                    } else {
                        return undefined;
                    }
                },
                check.isTruthy,
            ),
            {
                mapTo,
                mapFrom,
            },
        );
    }
}

/** @category Internal */
export type ArrayOrSelectParam<T extends PropertyKey> =
    | ReadonlyArray<T>
    | Readonly<Partial<Record<T, boolean>>>;

/** @category Internal */
export const defaultLightThemePair: RequiredAndNotNull<NoRefColorInit> = {
    background: 'white',
    foreground: 'black',
};

/** @category Internal */
export const defaultDarkThemePair: RequiredAndNotNull<NoRefColorInit> = {
    background: 'black',
    foreground: 'white',
};

/** @category Internal */
export const defaultContrastLevels: Readonly<ArrayOrSelectParam<ContrastLevelName>> =
    getEnumValues(ContrastLevelName);

/**
 * Extra contrast levels generated by {@link buildColorTheme} beyond the standard `ContrastLevelName`
 * values. `highest-contrast` always picks the palette color with the most contrast against the
 * fixed color; `lowest-contrast` always picks the closest.
 *
 * @category Internal
 */
export enum ExtremeContrastLevel {
    HighestContrast = 'highest-contrast',
    LowestContrast = 'lowest-contrast',
}

/**
 * Picks the absolute lightest or darkest palette color based on which extreme produces the most (or
 * least) contrast against the fixed color.
 */
function resolveExtremeContrastColor({
    comparison,
    isHighestContrast,
    lightestColorString,
    darkestColorString,
}: Readonly<{
    comparison: Readonly<
        | {foreground: string; background: ReadonlyArray<string>}
        | {foreground: ReadonlyArray<string>; background: string}
    >;
    isHighestContrast: boolean;
    lightestColorString: string;
    darkestColorString: string;
}>): string {
    const paletteIsBackground = check.isArray(comparison.background);
    const fixedColor = paletteIsBackground
        ? (comparison.foreground as string)
        : comparison.background;

    const lightContrastParams = paletteIsBackground
        ? {
              foreground: fixedColor,
              background: lightestColorString,
          }
        : {
              foreground: lightestColorString,
              background: fixedColor,
          };
    const darkContrastParams = paletteIsBackground
        ? {
              foreground: fixedColor,
              background: darkestColorString,
          }
        : {
              foreground: darkestColorString,
              background: fixedColor,
          };

    const lightestContrast = Math.abs(calculateContrast(lightContrastParams).contrast);
    const darkestContrast = Math.abs(calculateContrast(darkContrastParams).contrast);

    return isHighestContrast
        ? lightestContrast > darkestContrast
            ? lightestColorString
            : darkestColorString
        : lightestContrast < darkestContrast
          ? lightestColorString
          : darkestColorString;
}

type ColorPreference = 'lightest' | 'darkest';

function findColorWithPreference({
    colors,
    desiredContrastLevel,
    preference,
    lightnessProxies,
}: Readonly<{
    colors: Readonly<
        | {foreground: string; background: ReadonlyArray<string>}
        | {foreground: ReadonlyArray<string>; background: string}
    >;
    desiredContrastLevel: ContrastLevelName;
    preference: ColorPreference;
    /** Pre-computed contrast-against-white values per color string. Higher = darker. */
    lightnessProxies: Readonly<Partial<Record<string, number>>>;
}>): string | undefined {
    const minContrast = contrastLevelNameMap[desiredContrastLevel].min;

    const candidateColors: ReadonlyArray<string> = check.isArray(colors.foreground)
        ? colors.foreground
        : check.isArray(colors.background)
          ? colors.background
          : [];

    const qualifying = candidateColors.filter((candidate) => {
        const foreground = check.isArray(colors.foreground) ? candidate : colors.foreground;
        const background = check.isArray(colors.foreground) ? colors.background : candidate;
        return (
            Math.abs(
                calculateContrast({
                    foreground,
                    background: background as string,
                }).contrast,
            ) >= minContrast
        );
    });

    if (qualifying.length === 0) {
        return undefined;
    }

    return qualifying.reduce((best: string, color: string) => {
        const bestProxy = lightnessProxies[best] ?? 0;
        const colorProxy = lightnessProxies[color] ?? 0;
        return preference === 'lightest'
            ? colorProxy < bestProxy
                ? color
                : best
            : colorProxy > bestProxy
              ? color
              : best;
    });
}

/** The highest APCA contrast magnitude that any color pair reaches. */
const maxContrast = 106;

/**
 * Finds the palette color that pairs with the fixed color at exactly the desired contrast level.
 * Palette colors whose step suffix is a multiple of 100 are preferred over in-between steps. Among
 * the remaining candidates, on-self pairs pick the lowest contrast (so their tints stay as light as
 * the level allows) and all other pairs pick the contrast closest to 40% of the way up the level.
 * `excludedColorString` is only picked when it is the sole palette color in the level.
 *
 * @returns `undefined` if no palette color reaches the desired level.
 */
function findColorInContrastLevel({
    comparison,
    desiredContrastLevel,
    paletteColors,
    isSelfContrast,
    excludedColorString,
}: Readonly<{
    comparison: Readonly<
        | {foreground: string; background: ReadonlyArray<string>}
        | {foreground: ReadonlyArray<string>; background: string}
    >;
    desiredContrastLevel: ContrastLevelName;
    paletteColors: Readonly<Partial<Record<string, PaletteColor>>>;
    isSelfContrast: boolean;
    excludedColorString?: string | undefined;
}>): string | undefined {
    const levelIndex = orderedContrastLevelNames.indexOf(desiredContrastLevel);
    const levelMin = contrastLevelNameMap[desiredContrastLevel].min;
    const higherLevel = orderedContrastLevelNames[levelIndex - 1];
    const levelMax = higherLevel ? contrastLevelNameMap[higherLevel].min : maxContrast;
    const targetContrast = levelMin + 0.4 * (levelMax - levelMin);

    const paletteSide: ReadonlyArray<string> = check.isArray(comparison.foreground)
        ? comparison.foreground
        : check.isArray(comparison.background)
          ? comparison.background
          : [];

    const levelCandidates = filterMap(
        paletteSide,
        (candidate) => {
            const foreground = check.isString(comparison.foreground)
                ? comparison.foreground
                : candidate;
            const background = check.isString(comparison.background)
                ? comparison.background
                : candidate;
            if (foreground === background) {
                return undefined;
            }
            const contrast = calculateContrast({
                foreground,
                background,
            });

            return contrast.contrastLevel.name === desiredContrastLevel
                ? {
                      color: candidate,
                      contrast: Math.abs(contrast.contrast),
                  }
                : undefined;
        },
        check.isTruthy,
    );
    const allowedCandidates = levelCandidates.filter(
        (candidate) => candidate.color !== excludedColorString,
    );
    const candidates = allowedCandidates.length ? allowedCandidates : levelCandidates;
    const wholeHundredSteps = candidates.filter(
        (candidate) => Number(paletteColors[candidate.color]?.suffix) % 100 === 0,
    );
    const preferredCandidates = wholeHundredSteps.length ? wholeHundredSteps : candidates;

    function score(candidate: Readonly<{contrast: number}>) {
        return isSelfContrast ? candidate.contrast : Math.abs(candidate.contrast - targetContrast);
    }

    return preferredCandidates.reduce<(typeof candidates)[number] | undefined>(
        (best, candidate) => (!best || score(candidate) < score(best) ? candidate : best),
        undefined,
    )?.color;
}

/**
 * Options for {@link buildColorTheme}.
 *
 * @category Internal
 */
export type BuildLowLevelColorThemeOptions = PartialWithUndefined<{
    /**
     * Theme var prefix.
     *
     * @default 'vir'
     */
    prefix: string;
    /**
     * The light mode page colors: the default theme colors for {@link defineColorTheme}, and the
     * colors that light mode contrast levels are measured against. Defaults to
     * {@link defaultLightThemePair}.
     *
     * @default defaultLightThemePair
     */
    defaultTheme: RequiredAndNotNull<NoRefColorInit>;
    /**
     * The dark mode page colors: the dark override's default colors, and the colors that dark mode
     * contrast levels are measured against. Defaults to {@link defaultDarkThemePair}.
     *
     * @default defaultDarkThemePair
     */
    darkTheme: RequiredAndNotNull<NoRefColorInit>;
    /**
     * All font weights to cross colors with. Defaults to {@link defaultContrastLevels}.
     *
     * @default defaultContrastLevels
     */
    crossContrastLevels: Readonly<ArrayOrSelectParam<ContrastLevelName>>;
    /**
     * Color values to omit from the grouping. Defaults to
     * {@link defaultOmittedColorGroupColorValues}.
     *
     * @default defaultOmittedColorGroupColorValues
     */
    omittedColorValues: ReadonlyArray<string>;
    /**
     * Palette steps to use as the text color of each color group's on-self pairs, keyed by color
     * group name. A missing color group or mode falls back to the lightest palette color that
     * reaches small-body contrast on the lightest palette color (light mode), or the darkest
     * palette color that reaches small-body contrast on the darkest palette color (dark mode). When
     * no palette color reaches a level with this text color, that level steps to a higher-contrast
     * text color.
     *
     * @example
     *
     * ```ts
     * {
     *     green: {light: 800, dark: 100},
     * }
     * ```
     */
    onSelfForegroundSteps: Readonly<
        Record<string, Readonly<PartialWithUndefined<{light: number; dark: number}>>>
    >;
}>;

/**
 * Creates a color theme from a color palette.
 *
 * @category Color Theme
 */
export function buildColorTheme(
    colorPalette: Readonly<ColorPaletteVars>,
    {
        omittedColorValues = defaultOmittedColorGroupColorValues,
        crossContrastLevels = defaultContrastLevels,
        prefix = 'vir',
        onSelfForegroundSteps = {},
        defaultTheme: lightTheme = defaultLightThemePair,
        darkTheme = defaultDarkThemePair,
    }: Readonly<BuildLowLevelColorThemeOptions> = {},
) {
    const contrastLevels = extractParam<ContrastLevelName>(crossContrastLevels, {
        mapFrom: contrastLevelLabel,
    });
    const colorGroups = groupColors(colorPalette, omittedColorValues);
    const defaultTheme: Readonly<DefaultColorThemeInit> = {
        background: lightTheme.background,
        foreground: lightTheme.foreground,
        prefix,
    };

    const lightThemeColors: Record<CssVarName, ColorInit> = {};
    const darkThemeOverrides: Record<CssVarName, ColorInit> = {};

    // Compute these once outside the loop since they don't change
    const allContrastLevels: ReadonlyArray<ContrastLevelName | ExtremeContrastLevel> = [
        ExtremeContrastLevel.HighestContrast,
        ...contrastLevels,
        ExtremeContrastLevel.LowestContrast,
    ];
    const allCrosses = crossProduct({
        crossWith: [
            'color-in-foreground-light-mode',
            'color-in-foreground-dark-mode',
            'color-behind-bg-light-mode',
            'color-behind-bg-dark-mode',
            'color-behind-fg-light-mode',
            'color-behind-fg-dark-mode',
            'color-on-self-light-mode',
            'color-on-self-dark-mode',
        ],
        contrast: allContrastLevels,
    });
    const defaultForegroundString: string = noRefColorInitToString(defaultTheme.foreground);
    const defaultBackgroundString: string = noRefColorInitToString(defaultTheme.background);
    const darkForegroundString: string = noRefColorInitToString(darkTheme.foreground);
    const darkBackgroundString: string = noRefColorInitToString(darkTheme.background);

    Object.entries(colorGroups).forEach(
        ([
            colorGroupName,
            colors,
        ]) => {
            assert.isLengthAtLeast(colors, 1);
            const colorStrings: string[] = colors.map((color) => color.definition.default);
            const firstColor = colors[0];

            // Create an object for O(1) color lookup instead of O(n) find()
            const colorByDefault = arrayToObject(colors, (color) => {
                return {
                    key: color.definition.default,
                    value: color,
                };
            });

            /**
             * Pre-computed darkness per color: contrast against white minus contrast against black.
             * Higher value = darker shade. APCA clips low contrast to 0, so either measure alone
             * ties the palette's lightest (or darkest) steps.
             */
            const lightnessProxies = arrayToObject(colorStrings, (colorString) => {
                return {
                    key: colorString,
                    value:
                        Math.abs(
                            calculateContrast({
                                foreground: colorString,
                                background: '#ffffff',
                            }).contrast,
                        ) -
                        Math.abs(
                            calculateContrast({
                                foreground: colorString,
                                background: '#000000',
                            }).contrast,
                        ),
                };
            });

            /** Lightest palette color (least contrast against white). */
            const lightestColorString = colorStrings.reduce((lightest, color) => {
                return (lightnessProxies[color] ?? 0) < (lightnessProxies[lightest] ?? 0)
                    ? color
                    : lightest;
            });
            /** Darkest palette color (most contrast against white). */
            const darkestColorString = colorStrings.reduce((darkest, color) => {
                return (lightnessProxies[color] ?? 0) > (lightnessProxies[darkest] ?? 0)
                    ? color
                    : darkest;
            });

            /** Palette color string for the given on-self foreground step, if one was given. */
            function findSelfForegroundStep(step: number | undefined) {
                if (step == undefined) {
                    return undefined;
                }
                return assertWrap.isDefined(
                    colors.find((color) => color.suffix === String(step)),
                    `On-self foreground step ${step} does not exist in color '${colorGroupName}'.`,
                ).definition.default;
            }

            /**
             * On-self light mode: lightest fg achieving small-body contrast on the lightest palette
             * bg. The starting point for each on-self cross; see `findCrossSelfForeground`.
             */
            const lightSelfFgString =
                findSelfForegroundStep(onSelfForegroundSteps[colorGroupName]?.light) ||
                assertWrap.isTruthy(
                    findColorWithPreference({
                        colors: {
                            foreground: colorStrings,
                            background: lightestColorString,
                        },
                        desiredContrastLevel: ContrastLevelName.SmallBodyText,
                        preference: 'lightest',
                        lightnessProxies,
                    }),
                    `Failed to find light mode on-self foreground color for ${firstColor.colorName}`,
                );
            /**
             * On-self dark mode: darkest fg achieving small-body contrast on the darkest palette
             * bg. The starting point for each on-self cross; see `findCrossSelfForeground`.
             */
            const darkSelfFgString =
                findSelfForegroundStep(onSelfForegroundSteps[colorGroupName]?.dark) ||
                assertWrap.isTruthy(
                    findColorWithPreference({
                        colors: {
                            foreground: colorStrings,
                            background: darkestColorString,
                        },
                        desiredContrastLevel: ContrastLevelName.SmallBodyText,
                        preference: 'darkest',
                        lightnessProxies,
                    }),
                    `Failed to find dark mode on-self foreground color for ${firstColor.colorName}`,
                );
            // Pre-compute base name parts that don't change per cross
            const baseNameParts = [
                prefix,
                firstColor.colorName,
            ];
            /**
             * On-self foreground for a single cross. Starts at the group's on-self foreground and,
             * when no tint reaches the desired level with it, steps toward more contrast (darker in
             * light mode, lighter in dark mode) until one does.
             */
            /**
             * Palette colors on the tint side of an on-self foreground: lighter than it in light
             * mode, darker in dark mode. Keeps every on-self row's background on the same side of
             * its text so the rows progress steadily toward the text color.
             */
            function findTintColors(foreground: string, isDarkMode: boolean) {
                const foregroundProxy = lightnessProxies[foreground] ?? 0;
                return colorStrings.filter((color) => {
                    const proxy = lightnessProxies[color] ?? 0;
                    return isDarkMode ? proxy > foregroundProxy : proxy < foregroundProxy;
                });
            }
            function findCrossSelfForeground({
                startColorString,
                isDarkMode,
                desiredContrastLevel,
            }: Readonly<{
                startColorString: string;
                isDarkMode: boolean;
                desiredContrastLevel: ContrastLevelName;
            }>) {
                const startProxy = lightnessProxies[startColorString] ?? 0;
                const candidates = [
                    startColorString,
                    ...colorStrings
                        .filter((color) => {
                            const proxy = lightnessProxies[color] ?? 0;
                            return isDarkMode ? proxy < startProxy : proxy > startProxy;
                        })
                        .toSorted((first, second) => {
                            const difference =
                                (lightnessProxies[first] ?? 0) - (lightnessProxies[second] ?? 0);
                            return isDarkMode ? -difference : difference;
                        }),
                ];
                return (
                    candidates.find((foreground) => {
                        return findColorInContrastLevel({
                            comparison: {
                                foreground,
                                background: findTintColors(foreground, isDarkMode),
                            },
                            desiredContrastLevel,
                            paletteColors: colorByDefault,
                            isSelfContrast: true,
                        });
                    }) || startColorString
                );
            }
            /**
             * The highest contrast on-self pair puts the color's opposite end on its extreme tint
             * so that it never repeats the small-body pair. The lowest contrast on-self pair uses
             * the foreground that reaches the highest level.
             */
            function findExtremeSelfForeground({
                isDarkMode,
                isHighestContrast,
            }: Readonly<{
                isDarkMode: boolean;
                isHighestContrast: boolean;
            }>) {
                return isHighestContrast
                    ? isDarkMode
                        ? lightestColorString
                        : darkestColorString
                    : findCrossSelfForeground({
                          startColorString: isDarkMode ? darkSelfFgString : lightSelfFgString,
                          isDarkMode,
                          desiredContrastLevel: ContrastLevelName.SmallBodyText,
                      });
            }
            allCrosses.forEach((cross) => {
                const isExtremeCross =
                    cross.contrast === ExtremeContrastLevel.HighestContrast ||
                    cross.contrast === ExtremeContrastLevel.LowestContrast;
                const isSelfCross =
                    cross.crossWith === 'color-on-self-light-mode' ||
                    cross.crossWith === 'color-on-self-dark-mode';
                const startSelfFgString =
                    cross.crossWith === 'color-on-self-light-mode'
                        ? lightSelfFgString
                        : darkSelfFgString;
                const isDarkSelfCross = cross.crossWith === 'color-on-self-dark-mode';
                const crossSelfFgString = isSelfCross
                    ? isExtremeCross
                        ? findExtremeSelfForeground({
                              isDarkMode: isDarkSelfCross,
                              isHighestContrast:
                                  cross.contrast === ExtremeContrastLevel.HighestContrast,
                          })
                        : findCrossSelfForeground({
                              startColorString: startSelfFgString,
                              isDarkMode: isDarkSelfCross,
                              desiredContrastLevel: cross.contrast,
                          })
                    : startSelfFgString;
                const comparison =
                    cross.crossWith === 'color-in-foreground-light-mode'
                        ? {
                              foreground: colorStrings,
                              background: defaultBackgroundString,
                          }
                        : cross.crossWith === 'color-in-foreground-dark-mode'
                          ? {
                                foreground: colorStrings,
                                background: darkBackgroundString,
                            }
                          : isSelfCross
                            ? {
                                  foreground: crossSelfFgString,
                                  background: findTintColors(crossSelfFgString, isDarkSelfCross),
                              }
                            : cross.crossWith === 'color-behind-bg-light-mode'
                              ? {
                                    foreground: defaultBackgroundString,
                                    background: colorStrings,
                                }
                              : cross.crossWith === 'color-behind-bg-dark-mode'
                                ? {
                                      foreground: darkBackgroundString,
                                      background: colorStrings,
                                  }
                                : cross.crossWith === 'color-behind-fg-light-mode'
                                  ? {
                                        foreground: defaultForegroundString,
                                        background: colorStrings,
                                    }
                                  : // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
                                    cross.crossWith === 'color-behind-fg-dark-mode'
                                    ? {
                                          foreground: darkForegroundString,
                                          background: colorStrings,
                                      }
                                    : undefined;

                /** Tracks which default reference each string value in the comparison maps to. */
                const referencesToDefault =
                    cross.crossWith === 'color-in-foreground-light-mode'
                        ? {
                              background: {
                                  refDefaultBackground: true as const,
                              },
                          }
                        : cross.crossWith === 'color-in-foreground-dark-mode'
                          ? {
                                background: {
                                    refDefaultBackground: true as const,
                                },
                            }
                          : cross.crossWith === 'color-behind-bg-light-mode'
                            ? {
                                  foreground: {
                                      refDefaultBackground: true as const,
                                  },
                              }
                            : cross.crossWith === 'color-behind-bg-dark-mode'
                              ? {
                                    foreground: {
                                        refDefaultBackground: true as const,
                                    },
                                }
                              : cross.crossWith === 'color-behind-fg-light-mode'
                                ? {
                                      foreground: {
                                          refDefaultForeground: true as const,
                                      },
                                  }
                                : cross.crossWith === 'color-behind-fg-dark-mode'
                                  ? {
                                        foreground: {
                                            refDefaultForeground: true as const,
                                        },
                                    }
                                  : undefined;

                if (!comparison) {
                    throw new Error(`Forgot to handle crossWith: '${cross.crossWith}'`);
                }

                /**
                 * The lowest contrast on-self pair is the tint nearest its text color, never the
                 * text color itself.
                 */
                function findCrossExtremeColor({
                    extremeComparison,
                    isHighestContrast,
                }: Readonly<{
                    extremeComparison: NonNullable<typeof comparison>;
                    isHighestContrast: boolean;
                }>) {
                    if (isSelfCross && !isHighestContrast) {
                        const foregroundProxy = lightnessProxies[crossSelfFgString] ?? 0;
                        return findTintColors(crossSelfFgString, isDarkSelfCross).reduce<
                            string | undefined
                        >((nearest, color) => {
                            return !nearest ||
                                Math.abs((lightnessProxies[color] ?? 0) - foregroundProxy) <
                                    Math.abs((lightnessProxies[nearest] ?? 0) - foregroundProxy)
                                ? color
                                : nearest;
                        }, undefined);
                    }
                    return resolveExtremeContrastColor({
                        comparison: extremeComparison,
                        isHighestContrast,
                        lightestColorString,
                        darkestColorString,
                    });
                }
                const neighborExtreme =
                    cross.contrast === ContrastLevelName.SmallBodyText
                        ? ExtremeContrastLevel.HighestContrast
                        : cross.contrast === ContrastLevelName.Invisible
                          ? ExtremeContrastLevel.LowestContrast
                          : undefined;
                /**
                 * Keeps the small-body and invisible pairs from repeating the highest and lowest
                 * contrast pairs, which would make the extremes indistinguishable from them.
                 */
                const excludedColorString =
                    neighborExtreme &&
                    (!isSelfCross ||
                        crossSelfFgString ===
                            findExtremeSelfForeground({
                                isDarkMode: isDarkSelfCross,
                                isHighestContrast:
                                    neighborExtreme === ExtremeContrastLevel.HighestContrast,
                            }))
                        ? findCrossExtremeColor({
                              extremeComparison: comparison,
                              isHighestContrast:
                                  neighborExtreme === ExtremeContrastLevel.HighestContrast,
                          })
                        : undefined;
                const matchedColorString = isExtremeCross
                    ? findCrossExtremeColor({
                          extremeComparison: comparison,
                          isHighestContrast:
                              cross.contrast === ExtremeContrastLevel.HighestContrast,
                      })
                    : findColorInContrastLevel({
                          comparison,
                          desiredContrastLevel: cross.contrast,
                          paletteColors: colorByDefault,
                          isSelfContrast: isSelfCross,
                          excludedColorString,
                      });
                const matchedColor = matchedColorString
                    ? colorByDefault[matchedColorString]
                    : undefined;

                if (!matchedColor) {
                    log.error(
                        `No valid '${colorGroupName}' color cross found for: ${stringify(cross)} with ${stringify(colorStrings)}`,
                    );
                    return undefined;
                }

                const isSelfContrast =
                    cross.crossWith === 'color-on-self-light-mode' ||
                    cross.crossWith === 'color-on-self-dark-mode';
                const isBehindBg =
                    cross.crossWith === 'color-behind-bg-light-mode' ||
                    cross.crossWith === 'color-behind-bg-dark-mode';
                const isBehindFg =
                    cross.crossWith === 'color-behind-fg-light-mode' ||
                    cross.crossWith === 'color-behind-fg-dark-mode';

                const colorValue: ColorInit = mapObjectValues(
                    comparison,
                    (key, value): ColorInitValue => {
                        if (check.isString(value)) {
                            /**
                             * For self-contrast modes, the foreground is the fixed string side —
                             * use its CSS var reference
                             */
                            if (isSelfContrast && key === 'foreground') {
                                const selfFgColor = colorByDefault[crossSelfFgString];
                                return selfFgColor?.definition.value || value;
                            }
                            const referenceToDefault =
                                referencesToDefault &&
                                check.isKeyOf(key, referencesToDefault) &&
                                referencesToDefault[key];

                            if (referenceToDefault) {
                                return referenceToDefault;
                            }
                            return value;
                        } else {
                            return matchedColor.definition.value;
                        }
                    },
                );

                const isLightMode =
                    cross.crossWith === 'color-in-foreground-light-mode' ||
                    cross.crossWith === 'color-on-self-light-mode' ||
                    cross.crossWith === 'color-behind-bg-light-mode' ||
                    cross.crossWith === 'color-behind-fg-light-mode';

                const nameSuffix = isSelfContrast
                    ? [
                          'on',
                          'self',
                          cross.contrast,
                      ]
                    : isBehindBg
                      ? [
                            'behind',
                            'bg',
                            cross.contrast,
                        ]
                      : isBehindFg
                        ? [
                              'behind',
                              'fg',
                              cross.contrast,
                          ]
                        : [
                              'foreground',
                              cross.contrast,
                          ];

                const name = [
                    ...baseNameParts,
                    ...nameSuffix,
                ].join('-') as CssVarName;

                if (isLightMode) {
                    lightThemeColors[name] = colorValue;
                } else {
                    darkThemeOverrides[name] = colorValue;
                }
            });
        },
    );

    const defaultLightTheme = defineColorTheme(defaultTheme, lightThemeColors);

    return {
        defaultLight: defaultLightTheme,
        darkOverride: defineColorThemeOverride(defaultLightTheme, 'dark', {
            defaultOverride: darkTheme,
            colorOverrides: darkThemeOverrides,
        }),
    };
}
