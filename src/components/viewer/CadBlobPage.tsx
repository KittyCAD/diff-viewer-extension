import React, { useEffect, useLayoutEffect, useState } from 'react'
import '@react-three/fiber'
import { Box, SegmentedControl, ThemeProvider } from '@primer/react'
import { FileBlob, MessageIds } from '../../chrome/types'
import { createPortal } from 'react-dom'
import { Loading } from '../Loading'
import { CadBlob } from './CadBlob'
import { ColorModeWithAuto } from '@primer/react/lib/ThemeProvider'
import { ErrorMessage } from './ErrorMessage'

function CadBlobPortal({
    element,
    section,
    toggle,
    owner,
    repo,
    sha,
    filename,
}: {
    element: HTMLElement
    section: HTMLElement
    toggle?: HTMLElement
    owner: string
    repo: string
    sha: string
    filename: string
}): React.ReactElement {
    const [loading, setLoading] = useState(true)
    const [richBlob, setRichBlob] = useState<FileBlob>()
    const [richSelected, setRichSelected] = useState(true)
    const toolbarContainer = toggle?.parentElement
    const blobContainer = section.parentElement

    useLayoutEffect(() => {
        element.classList.add('kittycad-injected-file')
        const display = toggle?.style.display
        if (toggle) toggle.style.display = 'none'
        return () => {
            element.classList.remove('kittycad-injected-file')
            if (toggle) toggle.style.display = display ?? ''
        }
    }, [element, toggle])

    // Hide the whole section so GitHub can replace its loading indicator
    // with an STL iframe after the navigation event without showing both.
    useLayoutEffect(() => {
        if (!richSelected) return
        const display = section.style.display
        section.style.display = 'none'
        return () => {
            section.style.display = display
        }
    }, [section, richSelected])

    useEffect(() => {
        ;(async () => {
            setLoading(true)
            const response = await chrome.runtime.sendMessage({
                id: MessageIds.GetFileBlob,
                data: { owner, repo, sha, filename },
            })
            if ('error' in response) {
                console.log(response.error)
                setLoading(false)
            } else {
                setRichBlob(response as FileBlob)
                setLoading(false)
            }
        })()
    }, [owner, repo, sha, filename])

    return (
        <>
            {toolbarContainer &&
                createPortal(
                    <SegmentedControl
                        sx={{ mr: 0, order: -1 }} // prepend in flex
                        aria-label="File view"
                        data-kittycad-toggle=""
                        onChange={(index: number) => {
                            if (index < 2) {
                                setRichSelected(index === 0)
                                return
                            }
                            window.location.href = `https://github.com/${owner}/${repo}/blame/${sha}/${filename}`
                        }}
                    >
                        <SegmentedControl.Button selected={richSelected}>
                            Preview
                        </SegmentedControl.Button>
                        <SegmentedControl.Button selected={!richSelected}>
                            Code
                        </SegmentedControl.Button>
                        <SegmentedControl.Button>Blame</SegmentedControl.Button>
                    </SegmentedControl>,
                    toolbarContainer
                )}
            {blobContainer &&
                createPortal(
                    <Box
                        sx={{
                            display: richSelected ? 'block' : 'none',
                            width: '100%',
                        }}
                    >
                        {loading ? (
                            <Loading />
                        ) : (
                            <>
                                {richBlob ? (
                                    <CadBlob blob={richBlob.blob} />
                                ) : (
                                    <ErrorMessage />
                                )}
                            </>
                        )}
                    </Box>,
                    blobContainer
                )}
        </>
    )
}

export type CadBlobPageProps = {
    element: HTMLElement
    owner: string
    repo: string
    sha: string
    filename: string
    colorMode: ColorModeWithAuto
}

export function CadBlobPage({
    element,
    owner,
    repo,
    sha,
    filename,
    colorMode,
}: CadBlobPageProps): React.ReactElement | null {
    const section = element.querySelector<HTMLElement>(
        'section[aria-labelledby*=file-name-id]'
    )
    const toggle = element.querySelector<HTMLElement>(
        'ul[class*=SegmentedControl]:not([data-kittycad-toggle])'
    )
    if (!section || !toggle) return null

    // Keep GitHub's own Preview / Code / Blame controls when available.
    const nativePreview = toggle.childElementCount > 2
    if (
        nativePreview &&
        !toggle.querySelector('li:first-child button[aria-pressed="true"]')
    ) {
        return null
    }

    return (
        <ThemeProvider colorMode={colorMode}>
            <CadBlobPortal
                element={element}
                section={section}
                toggle={nativePreview ? undefined : toggle}
                owner={owner}
                repo={repo}
                sha={sha}
                filename={filename}
            />
        </ThemeProvider>
    )
}
