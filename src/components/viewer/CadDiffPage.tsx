import React, { useEffect, useState } from 'react'
import '@react-three/fiber'
import { Box, ThemeProvider } from '@primer/react'
import { FileDiff, MessageIds } from '../../chrome/types'
import type { mapInjectableDiffElements } from '../../chrome/web'
import { createPortal } from 'react-dom'
import { Loading } from '../Loading'
import { CadDiff } from './CadDiff'
import { SourceRichToggle } from './SourceRichToggle'
import { ColorModeWithAuto } from '@primer/react/lib/ThemeProvider'
import { ErrorMessage } from './ErrorMessage'

function CadDiffPortal({
    toolbar,
    body,
    file,
    owner,
    repo,
    sha,
    parentSha,
}: DiffTarget & {
    owner: string
    repo: string
    sha: string
    parentSha: string
}): React.ReactElement {
    const [loading, setLoading] = useState(true)
    const [richDiff, setRichDiff] = useState<FileDiff>()
    const [richSelected, setRichSelected] = useState(true)

    useEffect(() => {
        ;(async () => {
            setLoading(true)
            const response = await chrome.runtime.sendMessage({
                id: MessageIds.GetFileDiff,
                data: { owner, repo, sha, parentSha, file },
            })
            if ('error' in response) {
                console.log(response.error)
                setLoading(false)
            } else {
                setRichDiff(response as FileDiff)
                setLoading(false)
            }
        })()
    }, [file, owner, repo, sha, parentSha])

    return (
        <>
            {createPortal(
                <SourceRichToggle
                    disabled={loading}
                    richSelected={richSelected}
                    onSourceSelected={() => setRichSelected(false)}
                    onRichSelected={() => setRichSelected(true)}
                />,
                toolbar
            )}
            {richSelected &&
                createPortal(
                    <Box className="kittycad-diff-preview">
                        {loading ? (
                            <Loading />
                        ) : richDiff ? (
                            <CadDiff {...richDiff} />
                        ) : (
                            <ErrorMessage />
                        )}
                    </Box>,
                    body
                )}
        </>
    )
}

type DiffTarget = ReturnType<typeof mapInjectableDiffElements>[number]

export type CadDiffPageProps = {
    map: DiffTarget[]
    owner: string
    repo: string
    sha: string
    parentSha: string
    colorMode: ColorModeWithAuto
}

export function CadDiffPage({
    map,
    owner,
    repo,
    sha,
    parentSha,
    colorMode,
}: CadDiffPageProps): React.ReactElement {
    return (
        <ThemeProvider colorMode={colorMode}>
            <style>{`
                :has(> .kittycad-diff-preview) > :not(.kittycad-diff-preview),
                .file:has(.kittycad-diff-preview) .js-prose-diff-toggle-form,
                [role="region"][id^="diff-"]:has(.kittycad-diff-preview) ul[aria-label="File view"] {
                    display: none !important;
                }
            `}</style>
            {map.map(m => (
                <CadDiffPortal
                    key={m.file.filename}
                    {...m}
                    owner={owner}
                    repo={repo}
                    sha={sha}
                    parentSha={parentSha}
                />
            ))}
        </ThemeProvider>
    )
}
