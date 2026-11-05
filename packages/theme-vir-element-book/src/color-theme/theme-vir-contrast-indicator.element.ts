/* node:coverage disable */

import {mapObjectValues, round} from '@augment-vir/common';
import {
    contrastLevelLabel,
    ContrastLevelName,
    type CalculatedContrast,
    type FontWeight,
} from '@electrovir/color';
import {css, defineElement, html, unsafeCSS} from 'element-vir';

/**
 * Shows a calculated contrast's Lc value, level label, and minimum font size for the given weight.
 * The label is out of flow, so it never widens its container: give it horizontal room.
 *
 * @category Color Theme
 */
export const ThemeVirContrastIndicator = defineElement<{
    contrast: Readonly<CalculatedContrast>;
    fontWeight: FontWeight;
}>()({
    tagName: 'theme-vir-contrast-indicator',
    styles: css`
        :host {
            display: block;
            position: relative;
            font-size: 10px;
        }

        /** Out of flow so a long label never widens or wraps its color pair. */
        .wrapper {
            position: absolute;
            top: 0;
            left: 50%;
            transform: translateX(-50%);
            white-space: nowrap;
            color: #aaa;
        }

        .${unsafeCSS(ContrastLevelName.Invisible)} {
            color: red;
        }
        .${unsafeCSS(ContrastLevelName.Decoration)} {
            color: #ff6600;
        }
        .${unsafeCSS(ContrastLevelName.Placeholder)} {
            color: #a5a520;
        }

        .gauge-text + .gauge-text {
            border-left: 1px solid #ccc;
            padding-left: 1ex;
        }
    `,
    render({inputs}) {
        const title = [
            inputs.contrast.contrastLevel.description,
            '\nFont weights to font sizes:',
            JSON.stringify(
                mapObjectValues(inputs.contrast.fontSizes, (weight, size) => {
                    return round(size, {
                        digits: 1,
                    });
                }),
                null,
                4,
            ),
        ].join('\n');

        const fontSize =
            inputs.contrast.fontSizes[inputs.fontWeight] > 150
                ? '-'
                : `${round(inputs.contrast.fontSizes[inputs.fontWeight], {
                      digits: 1,
                  })}px`;

        return html`
            <div title=${title} class="wrapper ${inputs.contrast.contrastLevel.name}">
                <span class="gauge-text">${Math.round(inputs.contrast.contrast)} Lc</span>
                <span class="gauge-text">
                    ${contrastLevelLabel[inputs.contrast.contrastLevel.name]}
                </span>
                <span class="gauge-text">${fontSize}</span>
            </div>
            &nbsp;
        `;
    },
});
