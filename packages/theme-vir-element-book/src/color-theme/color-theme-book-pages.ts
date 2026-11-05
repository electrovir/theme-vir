import {check} from '@augment-vir/assert';
import {getEnumValues, groupArrayBy, type PartialWithUndefined} from '@augment-vir/common';
import {ContrastLevelName, type ColorPair} from '@electrovir/color';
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
import {ViraColorPair} from 'vira';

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
    useVerticalLayout,
    prefixGroupByCount = 2,
    hideCopyCode,
    startMinimal,
}: {
    title: string;
    theme: Readonly<ColorTheme>;
} & PartialWithUndefined<{
    hideCopyCode: boolean;
    /** Sets the initial value of the "Minimal" checkbox, which shows each color as a small "A". */
    startMinimal: boolean;
    parent: Readonly<BookPage>;
    hideInverseColors: boolean;
    overrides: ReadonlyArray<Readonly<ColorThemeOverride>>;
    useVerticalLayout: boolean;
    /**
     * The number of CSS variable name prefixes to group colors by.
     *
     * @default 0
     */
    prefixGroupByCount: number;
}>) {
    const themeControls = {
        Minimal: definePageControl({
            controlType: BookPageControlType.Checkbox,
            initValue: !!startMinimal,
        }),
        'Show Var Names': definePageControl({
            controlType: BookPageControlType.Checkbox,
            initValue: false,
        }),
        'Show Contrast Tips': definePageControl({
            controlType: BookPageControlType.Checkbox,
            initValue: true,
        }),
    };

    const defaultThemeControls = {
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
    };

    const themeParentPage = defineBookPage({
        parent,
        title,
        controls: themeControls,
    });

    function buildThemeColorTemplate({
        controls,
        theme,
        themeColorName,
    }: {
        controls: Record<keyof typeof themeControls, boolean>;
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

        if (controls.Minimal) {
            return html`
                <div class="with-inverse">
                    ${buildMinimalColorTemplate(themeColor)}
                    ${inverseColor ? buildMinimalColorTemplate(inverseColor) : nothing}
                </div>
            `;
        }

        const normalTemplate = html`
            <${ViraColorPair.assign({
                color: themeColor,
                showVarValues: true,
                showVarNames: controls['Show Var Names'],
                showContrast: controls['Show Contrast Tips'],
                fontWeight: 400,
            })}></${ViraColorPair}>
        `;

        const inverseTemplate = inverseColor
            ? html`
                  <${ViraColorPair.assign({
                      color: inverseColor,
                      showVarValues: false,
                      showVarNames: controls['Show Var Names'],
                      showContrast: controls['Show Contrast Tips'],
                      fontWeight: 400,
                  })}></${ViraColorPair}>
              `
            : nothing;

        return html`
            <div class="with-inverse">${normalTemplate}${inverseTemplate}</div>
        `;
    }

    function buildMinimalColorTemplate(color: Readonly<ColorPair>) {
        return html`
            <div
                class="minimal-color"
                title=${[
                    color.foreground.name,
                    color.background.name,
                ].join('\n')}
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
        defineExample: DefineExampleCallback<
            EmptyObject,
            | (typeof themeParentPage.controls & typeof defaultThemeControls)
            | typeof themeParentPage.controls
        >,
        defaultTheme: Readonly<ColorTheme>,
        overrides: ReadonlyArray<Readonly<ColorThemeOverride>> | undefined,
    ) {
        const groups = groupArrayBy(Object.keys(defaultTheme.colors), (value) => {
            if (prefixGroupByCount) {
                return value.split('-').slice(0, prefixGroupByCount).join('-');
            } else {
                return value;
            }
        });

        Object.entries(groups).forEach(
            ([
                groupName,
                group,
            ]) => {
                if (!group) {
                    return;
                }

                defineExample({
                    title: groupName,
                    styles: css`
                        :host {
                            display: flex;
                            flex-direction: column;
                            gap: 4px;
                        }

                        .theme-wrapper {
                            display: contents;
                        }

                        .with-inverse {
                            display: flex;
                            flex-direction: column;
                            gap: 4px;
                        }

                        .minimal-sections {
                            display: flex;
                            gap: 4px;
                        }

                        .minimal-section {
                            display: flex;
                            flex-direction: column;
                            gap: 4px;
                        }

                        .minimal-color {
                            display: flex;
                            justify-content: center;
                            font-size: 20px;
                            font-weight: bold;
                            padding: 2px 8px;
                            border: 1px solid #ccc;
                            border-radius: 4px;
                        }
                    `,
                    render({controls}) {
                        const selectedOverride: ColorThemeOverride | undefined =
                            ('Theme Override' in controls &&
                                controls['Theme Override'] &&
                                overrides?.find(
                                    (override) => override.name === controls['Theme Override'],
                                )) ||
                            undefined;

                        const currentTheme = selectedOverride?.asTheme || defaultTheme;

                        function buildColorTemplates(themeColorNames: ReadonlyArray<string>) {
                            return themeColorNames.map((themeColorName) => {
                                return buildThemeColorTemplate({
                                    controls,
                                    theme: currentTheme,
                                    themeColorName,
                                });
                            });
                        }

                        if (controls.Minimal) {
                            const sections = Object.values(
                                groupArrayBy(group, getColorSectionName),
                            ).map((section) => {
                                return html`
                                    <div class="minimal-section">
                                        ${buildColorTemplates(section || [])}
                                    </div>
                                `;
                            });

                            return html`
                                <div class="minimal-sections">${sections}</div>
                            `;
                        }

                        return html`
                            <div class="theme-wrapper">${buildColorTemplates(group)}</div>
                        `;
                    },
                });
            },
        );
    }

    const descriptionParagraphs = [
        'Click a color preview to show CSS var names and values.',
    ];

    const defaultThemePage = defineBookPage({
        parent: themeParentPage,
        title: 'Default',
        descriptionParagraphs,
        useVerticalExamples: useVerticalLayout,
        controls: {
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
            ...defaultThemeControls,
        },
        defineExamples({defineExample}) {
            createThemePageExamples(defineExample, theme, overrides);
        },
    });

    const overridePages = (overrides || []).map((override) => {
        return defineBookPage({
            parent: themeParentPage,
            title: override.name,
            useVerticalExamples: useVerticalLayout,
            descriptionParagraphs,
            defineExamples({defineExample}) {
                createThemePageExamples(defineExample, override.asTheme, undefined);
            },
        });
    });

    return [
        themeParentPage,
        defaultThemePage,
        ...overridePages,
    ];
}
