/* node:coverage disable */

import {type ColorPair} from '@electrovir/color';
import {defineBookPage} from 'element-book';
import {html} from 'element-vir';
import {defineCssVars} from 'lit-css-vars';
import {ThemeVirColorPairContrastSummary} from './theme-vir-color-pair-contrast-summary.element.js';
import {ThemeVirColorPair} from './theme-vir-color-pair.element.js';

const mockColors = defineCssVars({
    'mock-foreground': '#1a1a2e',
    'mock-background': '#eaeaea',
    'low-contrast-foreground': '#888888',
    'low-contrast-background': '#aaaaaa',
});

const mockColorPair: ColorPair = {
    foreground: mockColors['mock-foreground'],
    background: mockColors['mock-background'],
};

const mockColorPairLowContrast: ColorPair = {
    foreground: mockColors['low-contrast-foreground'],
    background: mockColors['low-contrast-background'],
};

const colorElementsBookPage = defineBookPage({
    title: 'Color Elements',
    parent: undefined,
});

const colorPairExamples: ReadonlyArray<{
    title: string;
    inputs: (typeof ThemeVirColorPair)['InputsType'];
}> = [
    {
        title: 'basic',
        inputs: {
            color: mockColorPair,
            showVarValues: false,
            showVarNames: false,
            showContrast: false,
            fontWeight: 400,
        },
    },
    {
        title: 'with var names',
        inputs: {
            color: mockColorPair,
            showVarValues: false,
            showVarNames: true,
            showContrast: false,
            fontWeight: 400,
        },
    },
    {
        title: 'with var names and values',
        inputs: {
            color: mockColorPair,
            showVarValues: true,
            showVarNames: true,
            showContrast: false,
            fontWeight: 400,
        },
    },
    {
        title: 'with contrast',
        inputs: {
            color: mockColorPair,
            showVarValues: false,
            showVarNames: false,
            showContrast: true,
            fontWeight: 400,
        },
    },
    {
        title: 'bold font weight',
        inputs: {
            color: mockColorPair,
            showVarValues: false,
            showVarNames: false,
            showContrast: true,
            fontWeight: 700,
        },
    },
    {
        title: 'low contrast',
        inputs: {
            color: mockColorPairLowContrast,
            showVarValues: false,
            showVarNames: false,
            showContrast: true,
            fontWeight: 400,
        },
    },
    {
        title: 'all options enabled',
        inputs: {
            color: mockColorPair,
            showVarValues: true,
            showVarNames: true,
            showContrast: true,
            fontWeight: 400,
        },
    },
];

export const colorElementsBookPages = [
    colorElementsBookPage,
    defineBookPage({
        parent: colorElementsBookPage,
        title: ThemeVirColorPair.tagName,
        defineExamples({defineExample}) {
            colorPairExamples.forEach((example) => {
                defineExample({
                    title: example.title,
                    render() {
                        return html`
                            <${ThemeVirColorPair.assign(example.inputs)}></${ThemeVirColorPair}>
                        `;
                    },
                });
            });
        },
    }),
    defineBookPage({
        parent: colorElementsBookPage,
        title: ThemeVirColorPairContrastSummary.tagName,
        defineExamples({defineExample}) {
            defineExample({
                title: 'basic',
                render() {
                    return html`
                        <${ThemeVirColorPairContrastSummary.assign({
                            foregroundColor: '#1a1a2e',
                            backgroundColor: '#eaeaea',
                        })}></${ThemeVirColorPairContrastSummary}>
                    `;
                },
            });
        },
    }),
];
