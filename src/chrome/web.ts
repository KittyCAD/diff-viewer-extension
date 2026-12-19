import { ColorModeWithAuto } from '@primer/react/lib/ThemeProvider'
import { createRoot, Root } from 'react-dom/client'
import { isFilenameSupported } from './diff'
import { DiffEntry } from './types'

export type GithubPullUrlParams = {
    owner: string
    repo: string
    pull: number
}

export function getGithubPullUrlParams(
    url: string
): GithubPullUrlParams | undefined {
    const pullRe =
        /https:\/\/github\.com\/([a-zA-Z0-9_.-]+)\/([a-zA-Z0-9_.-]+)\/pull\/(\d+)\/(?:files|changes)\/?(?:[?#]|$)/
    const result = pullRe.exec(url)
    if (!result) {
        return undefined
    }

    const [, owner, repo, pull] = result
    console.log('Found a supported Github Pull Request URL:', owner, repo, pull)
    return { owner, repo, pull: parseInt(pull) }
}

export type GithubCommitUrlParams = {
    owner: string
    repo: string
    sha: string
}

export function getGithubCommitUrlParams(
    url: string
): GithubCommitUrlParams | undefined {
    const pullRe =
        /https:\/\/github\.com\/([a-zA-Z0-9_.-]+)\/([a-zA-Z0-9_.-]+)\/commit\/(\w+)/
    const result = pullRe.exec(url)
    if (!result) {
        return undefined
    }

    const [, owner, repo, sha] = result
    console.log('Found a supported Github Commit URL:', owner, repo, sha)
    return { owner, repo, sha }
}

export type GithubCommitWithinPullUrlParams = {
    owner: string
    repo: string
    pull: number
    sha: string
}

export function getGithubCommitWithinPullUrlParams(
    url: string
): GithubCommitWithinPullUrlParams | undefined {
    const pullRe =
        /https:\/\/github\.com\/([a-zA-Z0-9_.-]+)\/([a-zA-Z0-9_.-]+)\/pull\/(\d+)\/commits\/(\w+)/
    const result = pullRe.exec(url)
    if (!result) {
        return undefined
    }

    const [, owner, repo, pull, sha] = result
    console.log(
        'Found a supported Github Commit witin Pull URL:',
        owner,
        repo,
        pull,
        sha
    )
    return { owner, repo, sha, pull: parseInt(pull) }
}

export type GithubBlobUrlParams = {
    owner: string
    repo: string
    sha: string
    filename: string
}

export function getGithubBlobUrlParams(
    url: string
): GithubBlobUrlParams | undefined {
    const blobRe =
        /https:\/\/github\.com\/([a-zA-Z0-9_.-]+)\/([a-zA-Z0-9_.-]+)\/blob\/(\w+)\/([^\0]+)/
    const result = blobRe.exec(url)
    if (!result) {
        return undefined
    }

    const [, owner, repo, sha, filename] = result
    console.log(
        'Found a supported Github Blob URL:',
        owner,
        repo,
        sha,
        filename
    )
    return { owner, repo, sha, filename }
}

export function getSupportedWebDiffElements(document: Document): HTMLElement[] {
    return [
        ...document.querySelectorAll<HTMLElement>(
            '.file[data-file-type], [role="region"][id^="diff-"]'
        ),
    ].filter(element => isFilenameSupported(getElementFilename(element) ?? ''))
}

export function getElementFilename(element: HTMLElement) {
    // GitHub wraps paths in the new Files changed headings in direction marks.
    return (
        element.querySelector('.file-info a[title]')?.getAttribute('title') ??
        element
            .querySelector('h3 a[href^="#diff-"] code')
            ?.textContent?.replace(/^\u200e|\u200e$/g, '')
    )
}

export function mapInjectableDiffElements(
    document: Document,
    files: DiffEntry[]
) {
    const byPath = new Map(files.map(file => [file.filename, file]))
    return getSupportedWebDiffElements(document).flatMap(element => {
        const file = byPath.get(getElementFilename(element) ?? '')
        const toolbar =
            element.querySelector<HTMLElement>('.file-info') ??
            element.querySelector('h3')?.parentElement
        const body =
            element.querySelector<HTMLElement>('.js-file-content') ??
            (element.matches('[role=region]') && element.children[1])
        return file && toolbar && body ? [{ element, file, toolbar, body }] : []
    })
}

export function createReactRoot(
    document: Document,
    id: string = 'kittycad-root'
): Root {
    // TODO: there's probably a better way than this to create a root?
    const node = document.createElement('div')
    node.id = id
    document.body.appendChild(node)
    return createRoot(node)
}

export function getGithubColorMode(document: Document): ColorModeWithAuto {
    const html = document.querySelector('html')
    const attr = 'data-color-mode'
    if (!html || !html.getAttribute(attr)) {
        return 'auto'
    }

    return html.getAttribute(attr) as ColorModeWithAuto
}
