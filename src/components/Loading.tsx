import { Box, Spinner } from '@primer/react'

export function Loading() {
    return (
        <Box
            display="flex"
            alignItems="center"
            justifyContent="center"
            width="100%"
            height="100%"
            minHeight={96}
        >
            <Spinner size="large" />
        </Box>
    )
}
