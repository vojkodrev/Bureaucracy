import ErrorAlert from '@/components/ErrorAlert'

type CustomerError = readonly [key: string, title: string, description: string, error: string | null | undefined]

export default function CustomerErrors({ errors }: { errors: readonly CustomerError[] }) {
    if (!errors.some(([, , , error]) => error)) return null

    return (
        <div className="mb-6 space-y-2">
            {errors.map(([key, title, description, error]) => error && (
                <ErrorAlert key={key} title={title} description={description} error={error} />
            ))}
        </div>
    )
}
