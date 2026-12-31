import ClearIcon from "@mui/icons-material/Clear"
import Visibility from "@mui/icons-material/Visibility"
import VisibilityOff from "@mui/icons-material/VisibilityOff"
import Box from "@mui/material/Box"
import Button from "@mui/material/Button"
import FormLabel from "@mui/material/FormLabel"
import IconButton from "@mui/material/IconButton"
import InputAdornment from "@mui/material/InputAdornment"
import {SvgIconProps} from "@mui/material/SvgIcon"
import TextField from "@mui/material/TextField"
import Tooltip from "@mui/material/Tooltip"
import {
    ComponentType,
    FC,
    ChangeEvent as ReactChangeEvent,
    ReactNode,
    useCallback,
    useEffect,
    useRef,
    useState,
} from "react"

import {isKeyValidationFailure, KeyValidationFailure, KeyValidationResult} from "../../../controller/llm/Providers"
import {LLMProvider} from "../../../state/Settings"
import {ConfirmationModal} from "../../Common/ConfirmationModal"
import {StatusLight} from "../../Common/StatusLight"
import {FadingCheckmark, useCheckmarkFade} from "../FadingCheckmark"
import InfoTip from "../InfoTip"
import {errorTitle, KeyFailure} from "./KeyFailure"

/** A logo image URL, or an icon component. */
export type ProviderLogo = string | ComponentType<SvgIconProps>

interface KeyInputProps {
    /** Checkmark shown after the key is saved. */
    readonly checkmark: ReturnType<typeof useCheckmarkFade>
    /** Latest validation failure for this provider, if any. */
    readonly failure?: KeyFailure
    readonly forgetKey: () => void
    /** Whether this vendor has an endpoint URL, like an LLM router. If so, the URL is shown, required, and saved with
     * the key. */
    readonly hasEndpoint: boolean
    readonly id: string
    readonly logo: ProviderLogo
    readonly onEndpointChange?: (vendor: LLMProvider, value: string) => void
    readonly onResultChange?: (vendor: LLMProvider, result: KeyValidationFailure | null) => void
    readonly onSave: (key: string, endpoint: string) => Promise<boolean>
    readonly onSaveUnverified?: (key: string, endpoint: string) => Promise<boolean>
    readonly onTest: (key: string, endpoint: string) => Promise<KeyValidationResult>
    readonly onValueChange?: (vendor: LLMProvider, value: string) => void
    /** Endpoint URL, if any. */
    readonly endpoint?: string
    readonly apiKey: string
    readonly placeholder: string
    /** Help shown in the info icon at the end of the key line. */
    readonly tooltip: ReactNode
    /** Help shown in the info icon at the end of the endpoint URL line, for vendors with `hasEndpoint`. */
    readonly endpointTooltip?: ReactNode
    readonly vendor: LLMProvider
}

/**
 * Component for inputting an API key for a given vendor, with the ability to test the key and forget the saved key.
 * For vendors with `hasEndpoint`, like an LLM router, it also takes the endpoint URL that the key is tested and
 * saved with.
 */
export const KeyInput: FC<KeyInputProps> = ({
    checkmark,
    endpointTooltip,
    failure,
    forgetKey,
    hasEndpoint,
    id,
    logo,
    onEndpointChange,
    onResultChange,
    onSave,
    onSaveUnverified,
    onTest,
    onValueChange,
    endpoint,
    apiKey,
    placeholder,
    tooltip,
    vendor,
}) => {
    // Identify the current test so edits invalidate it even if the same value is entered again.
    const currentTestRef = useRef<symbol | null>(null)
    const [inputValue, setInputValue] = useState<string>(apiKey ?? "")
    const [endpointValue, setEndpointValue] = useState<string>(endpoint ?? "")
    const [keyValidated, setKeyValidated] = useState<null | boolean>(null)
    const [isTesting, setIsTesting] = useState<boolean>(false)
    const [isSaving, setIsSaving] = useState<boolean>(false)
    const [confirmationDialogOpen, setConfirmationDialogOpen] = useState<boolean>(false)
    const [showKey, setShowKey] = useState<boolean>(false)
    const renderLogo = (): ReactNode => {
        if (typeof logo === "string") {
            return (
                <img
                    src={logo}
                    alt={`${vendor} logo`}
                    style={{maxWidth: "100%", maxHeight: "100%", objectFit: "contain"}}
                />
            )
        }
        const LogoIcon = logo
        return <LogoIcon titleAccess={`${vendor} logo`} />
    }

    const resetTestResult = useCallback(() => {
        currentTestRef.current = null
        setIsTesting(false)
        setKeyValidated(null)
        onResultChange?.(vendor, null)
    }, [onResultChange, vendor])

    const handleValueChange = (e: ReactChangeEvent<HTMLInputElement>) => {
        const newValue = e.target.value
        resetTestResult()
        setInputValue(newValue)
        onValueChange?.(vendor, newValue)
    }

    const changeEndpoint = (newValue: string) => {
        if (newValue === endpointValue) {
            return
        }
        resetTestResult()
        setEndpointValue(newValue)
        onEndpointChange?.(vendor, newValue)
    }

    const handleOnTest = async () => {
        resetTestResult()
        const request = Symbol("BYOK test")
        currentTestRef.current = request
        setIsTesting(true)
        try {
            const result = await onTest(inputValue, endpointValue)
            if (currentTestRef.current !== request) {
                return
            }
            setKeyValidated(result.ok)
            onResultChange?.(vendor, isKeyValidationFailure(result) ? result : null)
        } finally {
            if (currentTestRef.current === request) {
                currentTestRef.current = null
                setIsTesting(false)
            }
        }
    }

    const isValidating = isTesting || isSaving
    const isModified = inputValue !== apiKey || endpointValue !== (endpoint ?? "")
    // Test needs a key, and the endpoint URL too for vendors that have one. Saved keys can be tested again.
    const canTest = Boolean(inputValue) && !isValidating && (!hasEndpoint || Boolean(endpointValue))
    // Save also needs the key or endpoint URL to have changed since the last save
    const canSave = canTest && isModified

    // Sync when the key or endpoint changes from outside
    useEffect(() => {
        setInputValue(apiKey ?? "")
        setEndpointValue(endpoint ?? "")
        resetTestResult()
        onValueChange?.(vendor, apiKey ?? "")
        if (hasEndpoint) {
            onEndpointChange?.(vendor, endpoint)
        }
        return () => {
            currentTestRef.current = null
        }
    }, [hasEndpoint, endpoint, apiKey, vendor, onEndpointChange, resetTestResult, onValueChange])

    const handleClearInput = () => {
        resetTestResult()
        setInputValue("")
        onValueChange?.(vendor, "")
    }

    return (
        <Box
            data-testid={`${id}-input`}
            sx={{
                display: "grid",
                // Logo, vendor name, key, then the status light, buttons and info icon. The key keeps some width in
                // a narrow dialog, and the buttons wrap instead.
                gridTemplateColumns: "auto auto minmax(120px, 1fr) fit-content(55%)",
                alignItems: "start",
                width: "100%",
                minWidth: 0,
                columnGap: 1.5,
                rowGap: 1,
            }}
        >
            {confirmationDialogOpen ? (
                <ConfirmationModal
                    id={`${id}-forget-key-confirmation-modal`}
                    content={
                        `This will forget the currently saved API key for ${vendor} and you will need to enter ` +
                        " the key again to use networks that require it. Are you sure you want to continue?"
                    }
                    handleCancel={() => {
                        setConfirmationDialogOpen(false)
                    }}
                    handleOk={() => {
                        setConfirmationDialogOpen(false)
                        resetTestResult()
                        setInputValue("")
                        onValueChange?.(vendor, "")
                        forgetKey()
                    }}
                    okBtnLabel="Yes, forget key"
                    title={`Forget ${vendor} API key?`}
                />
            ) : null}
            <Box
                sx={{
                    width: 25,
                    height: 25,
                    mt: 1,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                }}
            >
                {renderLogo()}
            </Box>

            <FormLabel
                htmlFor={`${id}-key`}
                id={`${id}-label`}
                sx={{width: 90, flexShrink: 0, mt: 1}}
            >
                {vendor}
            </FormLabel>

            <TextField
                autoComplete="off"
                error={Boolean(failure)}
                helperText={
                    failure ? (
                        <>
                            <Box
                                component="span"
                                sx={{display: "block", fontWeight: 700}}
                            >
                                {errorTitle(failure)}
                            </Box>
                            {failure.canSaveUnverified ? (
                                <Box
                                    component="span"
                                    sx={{display: "block"}}
                                >
                                    The key could not be verified. You can keep editing or save it anyway.
                                </Box>
                            ) : null}
                            {failure.result.message ? (
                                <Box
                                    component="span"
                                    sx={{display: "block"}}
                                >
                                    {failure.result.message}
                                </Box>
                            ) : null}
                        </>
                    ) : undefined
                }
                id={`${id}-key`}
                onChange={handleValueChange}
                placeholder={placeholder}
                size="small"
                slotProps={{
                    formHelperText: {role: "alert", sx: {overflowWrap: "anywhere"}},
                    input: {
                        endAdornment: (
                            <InputAdornment position="end">
                                <Tooltip title={showKey ? "Hide API key" : "Show API key"}>
                                    {/*"span" required for tooltip when child is disabled. See:*/}
                                    {/*https://github.com/mui/material-ui/issues/8416*/}
                                    <span>
                                        <IconButton
                                            aria-label="toggle key visibility"
                                            disabled={!inputValue}
                                            onClick={() => setShowKey(!showKey)}
                                            onMouseDown={(e) => e.preventDefault()}
                                            size="small"
                                        >
                                            {showKey ? (
                                                <VisibilityOff fontSize="small" />
                                            ) : (
                                                <Visibility fontSize="small" />
                                            )}
                                        </IconButton>
                                    </span>
                                </Tooltip>
                                <IconButton
                                    aria-label="Clear input"
                                    edge="end"
                                    onClick={handleClearInput}
                                    size="small"
                                >
                                    <ClearIcon fontSize="small" />
                                </IconButton>
                            </InputAdornment>
                        ),
                    },
                }}
                // Type depends on whether we're showing or hiding the key
                type={showKey ? "text" : "password"}
                value={inputValue}
                variant="outlined"
            />
            <Box
                sx={{display: "flex", flexWrap: "wrap", alignItems: "center", minHeight: 40, columnGap: 1.5, rowGap: 1}}
            >
                <StatusLight
                    id={`${id}-status-light`}
                    statusValue={failure || keyValidated === false ? "red" : keyValidated ? "green" : "unknown"}
                />
                <Button
                    disabled={!canTest}
                    loading={isValidating}
                    onClick={handleOnTest}
                    size="small"
                    variant="contained"
                >
                    Test
                </Button>
                <Button
                    loading={isValidating}
                    onClick={async () => {
                        setIsSaving(true)
                        try {
                            await onSave(inputValue, endpointValue)
                        } finally {
                            setIsSaving(false)
                        }
                    }}
                    size="small"
                    variant="contained"
                    disabled={!canSave}
                >
                    Save
                </Button>
                <Button
                    onClick={() => setConfirmationDialogOpen(true)}
                    size="small"
                    variant="contained"
                    disabled={!apiKey || isValidating}
                >
                    Forget
                </Button>
                {/* On the key line, so they stay level with the key when the base URL lines show below it */}
                <FadingCheckmark show={checkmark.show} />
                <Box sx={{flexShrink: 0, ml: 0.5}}>
                    <InfoTip title={tooltip} />
                </Box>
            </Box>
            {hasEndpoint ? (
                <>
                    <FormLabel
                        htmlFor={`${id}-base-url`}
                        sx={{gridColumn: 2, mt: 1}}
                    >
                        Base URL
                    </FormLabel>
                    <TextField
                        autoComplete="off"
                        id={`${id}-base-url`}
                        // Drops spaces pasted around the URL. Trailing slashes stay, in case the router needs them.
                        onBlur={() => changeEndpoint(endpointValue.trim())}
                        onChange={(e) => changeEndpoint(e.target.value)}
                        placeholder="https://your-router.example.com/v1"
                        size="small"
                        slotProps={{
                            input: {
                                endAdornment: (
                                    <InputAdornment position="end">
                                        <IconButton
                                            aria-label={`Clear ${vendor} base URL`}
                                            edge="end"
                                            onClick={() => changeEndpoint("")}
                                            size="small"
                                        >
                                            <ClearIcon fontSize="small" />
                                        </IconButton>
                                    </InputAdornment>
                                ),
                            },
                        }}
                        type="url"
                        value={endpointValue}
                        variant="outlined"
                    />
                    <Box sx={{justifySelf: "end", ml: 0.5, mt: 1}}>
                        <InfoTip title={endpointTooltip} />
                    </Box>
                </>
            ) : null}
            {onSaveUnverified && canSave ? (
                <Box sx={{gridColumn: "1 / -1", display: "flex", gap: 1, justifyContent: "flex-end"}}>
                    <Button
                        onClick={resetTestResult}
                        size="small"
                    >
                        Keep editing
                    </Button>
                    <Button
                        onClick={() => onSaveUnverified(inputValue, endpointValue)}
                        size="small"
                        variant="outlined"
                    >
                        Save anyway
                    </Button>
                </Box>
            ) : null}
        </Box>
    )
}
