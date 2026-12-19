import { act, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'

vi.mock('../components/viewer/CadDiffPage', () => ({}))
vi.mock('../components/viewer/CadBlob', () => ({
    CadBlob: ({ blob }: { blob: string }) => blob,
}))

afterEach(() => {
    vi.unstubAllGlobals()
})

it('tracks the selected file when GitHub reuses the file section', async () => {
    document.body.innerHTML = `
        <div>
            <div class="react-blob-view-header-sticky">
                <ul class="SegmentedControl"><li>Code</li><li>Blame</li></ul>
            </div>
            <div><section aria-labelledby="file-name-id">Source</section></div>
        </div>`
    const original = document.body.firstElementChild!
    const replacement = original.cloneNode(true)
    const sendMessage = vi.fn(async ({ data }) => ({ blob: data.filename }))
    vi.stubGlobal('chrome', { runtime: { sendMessage } })
    await import('./content')
    async function navigate(file: string) {
        window.location.href =
            'https://github.com/KittyCAD/diff-samples/blob/main/' + file
        await act(async () => {
            document.dispatchEvent(new Event('soft-nav:react-done'))
        })
    }

    await navigate('box.step')
    expect(screen.getByText('box.step')).toBeTruthy()
    // GitHub can replace the initial server markup after navigation completes.
    await act(async () => {
        original.replaceWith(replacement)
    })
    expect(await screen.findByText('box.step')).toBeTruthy()
    expect(sendMessage).toHaveBeenCalledTimes(1)
    const section = document.querySelector('section')!
    const toggle = document.querySelector('ul')!
    expect(toggle.style.display).toBe('none')

    toggle.insertAdjacentHTML(
        'afterbegin',
        '<li><button aria-pressed="true">Preview</button></li>'
    )
    await navigate('box.stl')
    const frame = document.createElement('iframe')
    section.appendChild(frame)
    expect(screen.queryByText('box.step')).toBeNull()
    expect(screen.getByText('box.stl')).toBeTruthy()
    expect(toggle.style.display).toBe('')
    expect(getComputedStyle(frame).display).toBe('none')

    toggle.querySelector('button')!.setAttribute('aria-pressed', 'false')
    await navigate('box.stl?short_path=abc')
    expect(screen.queryByText('box.stl')).toBeNull()
    expect(getComputedStyle(frame).display).not.toBe('none')

    toggle.querySelector('button')!.setAttribute('aria-pressed', 'true')
    await navigate('box.stl')
    expect(screen.getByText('box.stl')).toBeTruthy()
    await navigate('README.md')
    expect(screen.queryByText('box.stl')).toBeNull()
    expect(document.querySelector('.kittycad-injected-file')).toBeNull()
    expect(getComputedStyle(frame).display).not.toBe('none')
    expect(toggle.style.display).toBe('')
})
