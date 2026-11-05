import {check, checkWrap} from '@augment-vir/assert';
import {getEnumValues, groupArrayBy, type PartialWithUndefined} from '@augment-vir/common';
import {Color, ContrastLevelName, type ColorPair} from '@electrovir/color';
import {
    BookPageControlType,
    defineBookPage,
    definePageControl,
    type BookPage,
    type DefineExampleCallback,
} from 'element-book';
import {css, html, listen, nothing, unsafeCSS} from 'element-vir';
import {
    ExtremeContrastLevel,
    generateThemeCode,
    type ColorTheme,
    type ColorThemeOverride,
} from 'theme-vir';
import {type EmptyObject} from 'type-fest';
import {tooltip} from 'vira';
import {ThemeVirColorPair} from './theme-vir-color-pair.element.js';

const noneOverridesSelectionValue = 'None';

const contrastLevelSuffixes = [
    ...getEnumValues(ExtremeContrastLevel),
    ...getEnumValues(ContrastLevelName),
]
    .map((level) => `-${level}`)
    /** Longest first so `-non-body` is matched before `-body`. */
    .toSorted((first, second) => second.length - first.length);

/** Strips the contrast level suffix so all contrast levels of one color section share a key. */
function getColorSectionName(themeColorName: string) {
    const suffix = contrastLevelSuffixes.find((suffix) => themeColorName.endsWith(suffix));

    return suffix ? themeColorName.slice(0, -suffix.length) : themeColorName;
}

/**
 * Resolves a theme color's `var(--name, fallback)` default down to its fallback's hex value.
 *
 * Recursion requires this explicit return type.
 */
function getRawColor(value: string): string {
    const trimmed = value.trim();
    const commaIndex = trimmed.indexOf(',');

    if (trimmed.startsWith('var(') && trimmed.endsWith(')') && commaIndex !== -1) {
        return getRawColor(trimmed.slice(commaIndex + 1, -1));
    }

    try {
        return new Color(trimmed).toFormattedStrings().hexString;
    } catch {
        return value;
    }
}

/**
 * Sets every one of the theme's CSS vars to its own default value. Without this, vars set further
 * up the page (like by a global theme picker) change how the theme's colors render.
 */
function buildPinnedThemeCss(theme: Readonly<ColorTheme>) {
    return unsafeCSS(
        [
            ...Object.values(theme.colors),
            ...Object.values(theme.inverse),
        ]
            .flatMap((themeColor) => {
                return [
                    themeColor.foreground,
                    themeColor.background,
                ];
            })
            .map((cssVar) => `${cssVar.name}: ${cssVar.default};`)
            .join('\n'),
    );
}

/**
 * How {@link createColorThemeBookPages} arranges each color group's colors.
 *
 * @category Internal
 */
export enum ColorThemeBookLayout {
    /** Each color group is a column. */
    Vertical = 'Vertical',
    /** Each color group is a row. */
    Horizontal = 'Horizontal',
    /** Each color group is a set of columns, one per color section (foreground, behind-bg, etc.). */
    Table = 'Table',
}

/**
 * Create multiple element-book pages to showcase a theme its overrides (if any).
 *
 * @category Color Theme
 */
export function createColorThemeBookPages({
    parent,
    title,
    theme,
    hideInverseColors,
    overrides,
    prefixGroupByCount = 2,
    hideCopyCode,
    startContrastDetails,
    startLayout = ColorThemeBookLayout.Horizontal,
}: {
    title: string;
    theme: Readonly<ColorTheme>;
} & PartialWithUndefined<{
    hideCopyCode: boolean;
    /**
     * Sets the initial value of the "Contrast Details" checkbox. When unchecked, each color is
     * shown as a small "A".
     */
    startContrastDetails: boolean;
    /**
     * Sets the initial value of the "Layout" dropdown.
     *
     * @default ColorThemeBookLayout.Horizontal
     */
    startLayout: ColorThemeBookLayout;
    parent: Readonly<BookPage>;
    hideInverseColors: boolean;
    overrides: ReadonlyArray<Readonly<ColorThemeOverride>>;
    /**
     * The number of CSS variable name prefixes to group colors by.
     *
     * @default 0
     */
    prefixGroupByCount: number;
}>) {
    const themeControls = {
        ...(hideCopyCode
            ? {}
            : {
                  copy: definePageControl({
                      controlType: BookPageControlType.Custom,
                      content: html`
                          <button
                              ${listen('click', async () => {
                                  const code = generateThemeCode(theme, {
                                      paletteVarName: 'viraColorPalette',
                                      overrides,
                                  });
                                  await navigator.clipboard.writeText(code);
                              })}
                          >
                              Copy Code
                          </button>
                      `,
                  }),
              }),
        'Theme Override': definePageControl({
            controlType: BookPageControlType.Dropdown,
            initValue: noneOverridesSelectionValue,
            options: [
                noneOverridesSelectionValue,
                ...(overrides || []).map((override) => {
                    if (override.name === noneOverridesSelectionValue) {
                        throw new Error(
                            `Cannot have theme override named '${noneOverridesSelectionValue}'`,
                        );
                    }

                    return override.name;
                }),
            ],
        }),
        Layout: definePageControl({
            controlType: BookPageControlType.Dropdown,
            initValue: startLayout,
            options: getEnumValues(ColorThemeBookLayout),
        }),
        'Contrast Details': definePageControl({
            controlType: BookPageControlType.Checkbox,
            initValue: !!startContrastDetails,
        }),
    };

    function buildThemeColorTemplate({
        controls,
        theme,
        themeColorName,
    }: {
        controls: Record<'Contrast Details', boolean>;
        theme: Readonly<ColorTheme>;
        themeColorName: string;
    }) {
        const themeColor = check.isKeyOf(themeColorName, theme.colors)
            ? theme.colors[themeColorName]
            : undefined;
        const inverseThemeColor = check.isKeyOf(themeColorName, theme.inverse)
            ? theme.inverse[themeColorName]
            : undefined;
        if (!themeColor || !inverseThemeColor) {
            throw new Error(`No theme color found by name '${themeColorName}'`);
        }

        const inverseColor = hideInverseColors ? undefined : inverseThemeColor;

        if (!controls['Contrast Details']) {
            return html`
                <div class="with-inverse">
                    ${buildMinimalColorTemplate(themeColor)}
                    ${inverseColor ? buildMinimalColorTemplate(inverseColor) : nothing}
                </div>
            `;
        }

        const normalTemplate = html`
            <${ThemeVirColorPair.assign({
                color: themeColor,
                showVarValues: true,
                showVarNames: false,
                showContrast: true,
                fontWeight: 400,
            })}
                ${buildColorTooltip(themeColor)}
            ></${ThemeVirColorPair}>
        `;

        const inverseTemplate = inverseColor
            ? html`
                  <${ThemeVirColorPair.assign({
                      color: inverseColor,
                      showVarValues: false,
                      showVarNames: false,
                      showContrast: true,
                      fontWeight: 400,
                  })}
                      ${buildColorTooltip(inverseColor)}
                  ></${ThemeVirColorPair}>
              `
            : nothing;

        return html`
            <div class="with-inverse">${normalTemplate}${inverseTemplate}</div>
        `;
    }

    function buildColorTooltip(color: Readonly<ColorPair>) {
        return tooltip(html`
            <div class="color-tooltip">
                <span>${color.foreground.name}: ${getRawColor(color.foreground.default)}</span>
                <span>${color.background.name}: ${getRawColor(color.background.default)}</span>
            </div>
        `);
    }

    function buildMinimalColorTemplate(color: Readonly<ColorPair>) {
        return html`
            <div
                class="minimal-color"
                ${buildColorTooltip(color)}
                style=${css`
                    color: ${unsafeCSS(color.foreground.default)};
                    background: ${unsafeCSS(color.background.default)};
                `}
            >
                A
            </div>
        `;
    }

    function createThemePageExamples(
        defineExample: DefineExampleCallback<EmptyObject, typeof themeControls>,
    ) {
        const groups = groupArrayBy(Object.keys(theme.colors), (value) => {
            if (prefixGroupByCount) {
                return value.split('-').slice(0, prefixGroupByCount).join('-');
            } else {
                return value;
            }
        });

        defineExample({
            title: 'All Colors',
            styles: css`
                .lines {
                    display: flex;
                    flex-wrap: wrap;
                    gap: 4px;
                    align-items: flex-start;
                }

                .line,
                .with-inverse {
                    display: flex;
                    flex-direction: column;
                    gap: 4px;
                }

                .line {
                    align-items: center;
                }

                .lines.${unsafeCSS(ColorThemeBookLayout.Horizontal)} {
                    flex-direction: column;
                    flex-wrap: nowrap;

                    & .line {
                        flex-direction: row;
                    }
                }

                .lines.minimal {
                    &,
                    & .line,
                    & .with-inverse {
                        gap: 0;
                    }
                }

                .minimal-color {
                    display: flex;
                    justify-content: center;
                    font-size: 20px;
                    font-weight: bold;
                    padding: 2px 8px;
                }

                .color-tooltip {
                    display: flex;
                    flex-direction: column;
                    font-family: monospace;
                }
            `,
            render({controls}) {
                const currentTheme =
                    overrides?.find((override) => override.name === controls['Theme Override'])
                        ?.asTheme || theme;

                const layout =
                    checkWrap.isEnumValue(controls.Layout, ColorThemeBookLayout) ||
                    ColorThemeBookLayout.Horizontal;

                function buildColorTemplates(themeColorNames: ReadonlyArray<string>) {
                    return themeColorNames.map((themeColorName) => {
                        return buildThemeColorTemplate({
                            controls,
                            theme: currentTheme,
                            themeColorName,
                        });
                    });
                }

                const lines = Object.values(groups).flatMap((group = []) => {
                    return layout === ColorThemeBookLayout.Table
                        ? Object.values(groupArrayBy(group, getColorSectionName))
                        : [group];
                });

                return html`
                    <div
                        class="lines ${layout} ${controls['Contrast Details'] ? '' : 'minimal'}"
                        style=${css`
                            ${buildPinnedThemeCss(currentTheme)}
                        `}
                    >
                        ${lines.map((line = []) => {
                            return html`
                                <div class="line">${buildColorTemplates(line)}</div>
                            `;
                        })}
                    </div>
                `;
            },
        });
    }

    const themePage = defineBookPage({
        parent,
        title,
        descriptionParagraphs: [
            'Hover a color to show its CSS var names and values.',
        ],
        controls: themeControls,
        defineExamples({defineExample}) {
            createThemePageExamples(defineExample);
        },
    });

    return [
        themePage,
    ];
}
