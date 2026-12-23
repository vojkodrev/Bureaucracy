import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button, buttonVariants } from '@/components/ui/button'
import { cn } from '@/lib/utils'

type Props = {
    previousPath?: string
    nextPath?: string
    recordName: string
}

const linkClassName = cn(buttonVariants({ variant: 'outline', size: 'icon' }))

export default function RecordNavigationLinks({ previousPath, nextPath, recordName }: Props) {
    const directions = [
        { label: `Previous ${recordName}`, path: previousPath, Icon: ChevronLeft },
        { label: `Next ${recordName}`, path: nextPath, Icon: ChevronRight },
    ]

    return <>{directions.map(({ label, path, Icon }) => path ? (
        <Link key={label} to={path} className={linkClassName} aria-label={label} title={label}>
            <Icon />
        </Link>
    ) : (
        <Button key={label} type="button" variant="outline" size="icon" aria-label={label} title={label} disabled>
            <Icon />
        </Button>
    ))}</>
}
