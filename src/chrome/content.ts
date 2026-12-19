import React from 'react'
import { CadDiffPage } from '../components/viewer/CadDiffPage'
import { CadBlobPage } from '../components/viewer/CadBlobPage'
import { Commit, DiffEntry, MessageIds, Pull } from './types'
import {
    getGithubPullUrlParams,
    mapInjectableDiffElements,
    getGithubCommitUrlParams,
    createReactRoot,
    getGithubBlobUrlParams,
    getGithubCommitWithinPullUrlParams,
    getGithubColorMode,
} from './web'
import gitHubInjection from 'github-injection'
import { isFilenameSupported } from './diff'

const root = createReactRoot(document)

type DiffPage = { path: string; observer?: MutationObserver }
let activeDiff: DiffPage | undefined

function injectDiff(
    owner: string,
    repo: string,
    sha: string,
    parentSha: string,
    files: DiffEntry[],
    page: DiffPage
) {
    if (page !== activeDiff) return
    const colorMode = getGithubColorMode(document)
    let map: ReturnType<typeof mapInjectableDiffElements> = []
    // GitHub loads and replaces individual files as they enter the viewport.
    const attach = () => {
        const next = mapInjectableDiffElements(document, files)
        if (
            next.length === map.length &&
            next.every(
                ({ file, toolbar, body }, i) =>
                    file === map[i].file &&
                    toolbar === map[i].toolbar &&
                    body === map[i].body
            )
        )
            return
        map = next
        root.render(
            React.createElement(CadDiffPage, {
                owner,
                repo,
                sha,
                parentSha,
                map,
                colorMode,
            })
        )
    }
    page.observer = new MutationObserver(attach)
    page.observer.observe(document.body, { childList: true, subtree: true })
    attach()
}

let blobObserver: MutationObserver | undefined

function syncBlob() {
    blobObserver?.disconnect()
    const { origin, pathname } = window.location
    const params = getGithubBlobUrlParams(origin + pathname)
    if (!params || !isFilenameSupported(params.filename)) {
        if (blobObserver) root.render(null)
        blobObserver = undefined
        return
    }

    // GitHub can replace the server-rendered file after soft-nav:react-done.
    // Reattach the same model only when its container has been detached.
    let element: HTMLElement | null | undefined
    const attach = () => {
        if (element?.isConnected) return
        element = document.querySelector<HTMLElement>(
            '.react-blob-view-header-sticky'
        )?.parentElement
        if (!element) return

        root.render(
            React.createElement(CadBlobPage, {
                key: pathname,
                ...params,
                element,
                colorMode: getGithubColorMode(document),
            })
        )
    }
    blobObserver = new MutationObserver(attach)
    blobObserver.observe(document.body, { childList: true, subtree: true })
    attach()
}

async function injectPullDiff(
    owner: string,
    repo: string,
    pull: number,
    page: DiffPage
) {
    const filesResponse = await chrome.runtime.sendMessage({
        id: MessageIds.GetGithubPullFiles,
        data: { owner, repo, pull },
    })
    if ('error' in filesResponse) throw filesResponse.error
    const files = filesResponse as DiffEntry[]
    const pullDataResponse = await chrome.runtime.sendMessage({
        id: MessageIds.GetGithubPull,
        data: { owner, repo, pull },
    })
    if ('error' in pullDataResponse) throw pullDataResponse.error
    const pullData = pullDataResponse as Pull
    const sha = pullData.head.sha
    const parentSha = pullData.base.sha
    injectDiff(owner, repo, sha, parentSha, files, page)
}

async function injectCommitDiff(
    owner: string,
    repo: string,
    sha: string,
    page: DiffPage
) {
    const response = await chrome.runtime.sendMessage({
        id: MessageIds.GetGithubCommit,
        data: { owner, repo, sha },
    })
    if ('error' in response) throw response.error
    const commit = response as Commit
    if (!commit.files) throw Error('Found no file changes in commit')
    if (!commit.parents.length) throw Error('Found no commit parent')
    const parentSha = commit.parents[0].sha
    injectDiff(owner, repo, sha, parentSha, commit.files, page)
}

async function run() {
    const { pathname, href } = window.location
    if (pathname === activeDiff?.path) return
    if (activeDiff) {
        activeDiff.observer?.disconnect()
        activeDiff = undefined
        root.render(null)
    }
    syncBlob()

    const pull = getGithubPullUrlParams(href)
    const commit =
        getGithubCommitUrlParams(href) ??
        getGithubCommitWithinPullUrlParams(href)
    if (!pull && !commit) return
    const page = { path: pathname }
    activeDiff = page
    try {
        if (pull) {
            await injectPullDiff(pull.owner, pull.repo, pull.pull, page)
        } else if (commit) {
            await injectCommitDiff(commit.owner, commit.repo, commit.sha, page)
        }
    } catch (error) {
        if (activeDiff === page) activeDiff = undefined
        console.error(error)
    }
}

gitHubInjection(run)

// Sidebar clicks and history traversal can finish without PJAX or Turbo.
document.addEventListener('soft-nav:react-done', run)
