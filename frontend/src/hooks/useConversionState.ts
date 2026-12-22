import { useLocation, useNavigationType } from 'react-router-dom'

export function useConversionState<T>() {
    const { state } = useLocation()
    const navigationType = useNavigationType()
    return navigationType === 'PUSH' ? state as T | null : null
}
