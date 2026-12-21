import { ElementHandle, Page } from '@playwright/test'
import { test, expect } from './fixtures'

test('popup page', async ({ page, extensionId }) => {
    await page.goto(`chrome-extension://${extensionId}/index.html`)
    await expect(page.locator('body')).toContainText('Enter a GitHub token')
    await expect(page.locator('body')).toContainText('Enter a Zoo token')
    const link = page.getByRole('link', {
        name: 'Create a token in your Zoo account',
    })
    await expect(link).toBeVisible()
    await expect(link).toHaveAttribute(
        'href',
        'https://zoo.dev/account/developer'
    )
})

test('authorized popup page', async ({
    page,
    extensionId,
    authorizedBackground,
}) => {
    await page.goto(`chrome-extension://${extensionId}/index.html`)
    await page.waitForSelector('button')
    await expect(page.locator('body')).toContainText('Sign out')
    await expect(page.locator('button')).toHaveCount(2)
})

async function getFirstDiffElement(page: Page, url: string, extension: string) {
    page.on('console', msg => console.log(msg.text()))
    await page.goto(url)

    // waiting for the canvas (that holds the diff) to show up
    await page.waitForSelector(
        `.js-file[data-file-type=".${extension}"] .js-file-content canvas`
    )

    // screenshot the file diff with its toolbar
    const element = await page.waitForSelector(
        `.js-file[data-file-type=".${extension}"]`
    )
    await page.waitForTimeout(1000) // making sure the element fully settled in
    return element
}

async function enableCombined(page: Page, element: ElementHandle) {
    const button = await element.$('.kittycad-combined-button')
    await button.click()
    await element.waitForSelector('text=Unchanged')
    expect(await element.$$('canvas')).toHaveLength(1)
    await page.waitForTimeout(1000) // allow the camera to settle before the snapshot
}

async function getBlobPreviewElement(page: Page, url: string) {
    page.on('console', msg => console.log(msg.text()))
    await page.goto(url)

    // waiting for the canvas (that holds the diff) to show up
    await page.waitForSelector('.kittycad-injected-file canvas')

    // screenshot the file diff with its toolbar
    const element = await page.waitForSelector('.kittycad-injected-file')
    await page.waitForTimeout(1000) // making sure the element fully settled in
    return element
}

test('pull request diff with a modified .obj file', async ({
    page,
    authorizedBackground,
}) => {
    const url = 'https://github.com/KittyCAD/diff-samples/pull/2/files'
    const element = await getFirstDiffElement(page, url, 'obj')
    const screenshot = await element.screenshot()
    expect(screenshot).toMatchSnapshot()

    await enableCombined(page, element)
    const screenshot2 = await element.screenshot()
    expect(screenshot2).toMatchSnapshot()
})

test('commit diff within pull request with a modified .stl file', async ({
    page,
    authorizedBackground,
}) => {
    const url = 'https://github.com/KittyCAD/diff-samples/pull/2/commits/1dc0d43a94dba95279fcfc112bb5dd4dfaac01ae'
    const element = await getFirstDiffElement(page, url, 'stl')
    const screenshot = await element.screenshot()
    expect(screenshot).toMatchSnapshot()

    await enableCombined(page, element)
    const screenshot2 = await element.screenshot()
    expect(screenshot2).toMatchSnapshot()
})

test('pull request diff with a modified .step file', async ({
    page,
    authorizedBackground,
}) => {
    // Combined must start even if the page drops extension frame messages.
    await page.addInitScript(() => {
        window.addEventListener(
            'message',
            event => {
                if (event.origin.startsWith('chrome-extension://'))
                    event.stopImmediatePropagation()
            },
            true
        )
    })
    const url = 'https://github.com/KittyCAD/diff-samples/pull/2/files'
    const element = await getFirstDiffElement(page, url, 'step')
    const screenshot = await element.screenshot()
    expect(screenshot).toMatchSnapshot()

    const step = page.locator('.js-file[data-file-type=".step"]')
    const obj = page.locator('.js-file[data-file-type=".obj"]')
    // Switching STEP views must leave the OBJ comparison running.
    const combined = step.or(obj).locator('.kittycad-combined-button')
    await expect(combined).toHaveCount(2)
    await combined.evaluateAll(buttons => {
        for (const button of buttons) (button as HTMLElement).click()
    })
    await step.getByText('2-up', { exact: true }).click()
    await expect(step.locator('canvas')).toHaveCount(2)
    await enableCombined(page, element)
    const layers = step.locator('.kittycad-diff-preview button[aria-pressed]')
    await expect(layers).toHaveCount(3)
    for (const layer of await layers.all()) {
        await expect(layer).toHaveAttribute('aria-pressed', 'true')
        await layer.click()
        await expect(layer).toHaveAttribute('aria-pressed', 'false')
        await layer.click()
    }
    await expect(obj.getByText('Unchanged')).toBeVisible()
    await step.getByText('2-up', { exact: true }).click()
    await expect(step.locator('canvas')).toHaveCount(2)
})

// TODO: fix this test https://github.com/KittyCAD/diff-viewer-extension/issues/711
// test('commit diff with an added .step file', async ({
//     page,
//     authorizedBackground,
// }) => {
//     const url =
//         'https://github.com/KittyCAD/diff-samples/commit/fd9eec79f0464833686ea6b5b34ea07145e32734'
//     const element = await getFirstDiffElement(page, url, 'step')
//     const screenshot = await element.screenshot()
//     expect(screenshot).toMatchSnapshot()
// })

// TODO: re-enable when .dae are supported
// test('commit diff with a modified .dae file as LFS', async ({
//     page,
//     authorizedBackground,
// }) => {
//     const url =
//         'https://github.com/KittyCAD/diff-samples/commit/b009cfd6dd1eb2d0c3ec0d31a21360766ad084e4'
//     const element = await getFirstDiffElement(page, url, 'dae')
//     const screenshot = await element.screenshot()
//     expect(screenshot).toMatchSnapshot()

//     await enableCombined(page, element)
//     const screenshot2 = await element.screenshot()
//     expect(screenshot2).toMatchSnapshot()
// })

test('blob preview with an .obj file', async ({
    page,
    authorizedBackground,
}) => {
    const url =
        'https://github.com/KittyCAD/diff-samples/blob/fd9eec79f0464833686ea6b5b34ea07145e32734/models/box.obj'
    const element = await getBlobPreviewElement(page, url)
    const screenshot = await element.screenshot()
    expect(screenshot).toMatchSnapshot()
})


test('blob preview with a .step file', async ({
    page,
    authorizedBackground,
}) => {
    const url =
        'https://github.com/KittyCAD/diff-samples/blob/fd9eec79f0464833686ea6b5b34ea07145e32734/models/box.step'
    const element = await getBlobPreviewElement(page, url)
    const screenshot = await element.screenshot()
    expect(screenshot).toMatchSnapshot()
})

test('blob preview with an .stl file', async ({
    page,
    authorizedBackground,
}) => {
    const url =
        'https://github.com/KittyCAD/diff-samples/blob/fd9eec79f0464833686ea6b5b34ea07145e32734/models/box.stl'
    const element = await getBlobPreviewElement(page, url)
    const screenshot = await element.screenshot()
    expect(screenshot).toMatchSnapshot()
})
