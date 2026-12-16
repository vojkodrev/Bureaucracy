import { useEffect, useState } from 'react'
import hljs from 'highlight.js/lib/core'
import xml from 'highlight.js/lib/languages/xml'
import formatXml from 'xml-formatter'
import ErrorAlert from '@/components/ErrorAlert'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { fetchInvoiceTaxConfirmationExchange, type InvoiceTaxConfirmationExchange } from './invoice-api'

hljs.registerLanguage('xml', xml)

function XmlCode({ source }: { source: string }) {
    const formatted = formatXml(source, {
        indentation: '  ',
        collapseContent: true,
        lineSeparator: '\n',
        throwOnFailure: false,
    })
    const highlighted = hljs.highlight(formatted, { language: 'xml' }).value

    return (
        <pre className="p-4 font-mono text-xs leading-relaxed sm:text-sm">
            <code
                className="[&_.hljs-tag]:text-sky-800 [&_.hljs-name]:font-semibold [&_.hljs-attr]:text-violet-700 [&_.hljs-string]:text-emerald-700 [&_.hljs-meta]:text-muted-foreground [&_.hljs-comment]:text-muted-foreground dark:[&_.hljs-tag]:text-sky-300 dark:[&_.hljs-attr]:text-violet-300 dark:[&_.hljs-string]:text-emerald-300"
                dangerouslySetInnerHTML={{ __html: highlighted }}
            />
        </pre>
    )
}

function TaxConfirmationExchange({ eor }: { eor: string }) {
    const [result, setResult] = useState<{ exchange: InvoiceTaxConfirmationExchange | null } | { error: string }>()

    useEffect(() => {
        const controller = new AbortController()
        fetchInvoiceTaxConfirmationExchange(eor, controller.signal)
            .then((exchange) => {
                if (!controller.signal.aborted) setResult({ exchange })
            })
            .catch((error: unknown) => {
                if (!controller.signal.aborted) {
                    setResult({ error: error instanceof Error ? error.message : 'Please try opening the dialog again.' })
                }
            })

        return () => controller.abort()
    }, [eor])

    if (!result) return <p role="status" className="text-muted-foreground">Loading XML…</p>
    if ('error' in result) return <ErrorAlert title="Could not load the FURS exchange" description="" error={result.error} />
    if (!result.exchange) return <p className="text-muted-foreground">No saved FURS exchange was found for this EOR.</p>

    return (
        <Tabs defaultValue="request" className="min-h-0 min-w-0">
            <TabsList aria-label="FURS XML">
                <TabsTrigger value="request">Request</TabsTrigger>
                <TabsTrigger value="response">Response</TabsTrigger>
            </TabsList>
            <TabsContent value="request" className="min-h-0 overflow-auto rounded-lg border bg-muted/40">
                <XmlCode source={result.exchange.request} />
            </TabsContent>
            <TabsContent value="response" className="min-h-0 overflow-auto rounded-lg border bg-muted/40">
                <XmlCode source={result.exchange.response} />
            </TabsContent>
        </Tabs>
    )
}

export default function TaxConfirmationExchangeDialog({ eor }: { eor: string }) {
    return (
        <Dialog>
            <DialogTrigger
                aria-label={`View tax confirmation XML for EOR ${eor}`}
                render={<Button type="button" variant="link" className="h-auto cursor-pointer whitespace-normal break-all p-0 text-right underline" />}
            >
                {eor}
            </DialogTrigger>
            <DialogContent className="h-[80dvh] grid-rows-[auto_minmax(0,1fr)] overflow-hidden sm:max-w-6xl">
                <DialogHeader className="pr-8">
                    <DialogTitle>FURS tax confirmation</DialogTitle>
                </DialogHeader>
                <TaxConfirmationExchange eor={eor} />
            </DialogContent>
        </Dialog>
    )
}
