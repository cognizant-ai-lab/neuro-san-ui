import CheckIcon from "@mui/icons-material/Check"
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
import Typography from "@mui/material/Typography"
import {ComponentType, FC, ChangeEvent as ReactChangeEvent, ReactNode, useEffect, useRef, useState} from "react"

import {isKeyValidationFailure, KeyValidationFailure, KeyValidationResult} from "../../controller/llm/Providers"
import {LLMProvider} from "../../state/Settings"
import {SHEEN_RADIUS} from "../../Theme/sheen"
import {ConfirmationModal} from "../Common/ConfirmationModal"
import {StatusLight} from "../Common/StatusLight"
import {FadingCheckmark, useCheckmarkFade} from "./FadingCheckmark"
import InfoTip from "./InfoTip"

/** A logo image URL, or an icon component. */
export type ProviderLogo = string | ComponentType<SvgIconProps>

/** Another vendor whose key is sent in the same field as this vendor's key, so only one of them can be saved. */
export interface KeyConflict {
    /** Whether the other vendor's key is saved, not only typed. */
    readonly isSaved: boolean
    readonly vendor: LLMProvider
}

/**
 * Trims a URL and drops trailing slashes, so "{url}/models" is well formed.
 */
const normalizeEndpoint = (url: string): string => url.trim().replace(/\/+$/u, "")

// A row under the key line, in the key field's grid column so it starts where the field does
const SubRow: FC<{children: ReactNode; textInset?: boolean}> = ({children, textInset}) => (
    <Box
        sx={{
            gridColumn: 3,
            display: "flex",
            alignItems: "center",
            columnGap: 1,
            // Text lines start past the field's rounded corner, where its border runs straight
            paddingLeft: textInset ? `${SHEEN_RADIUS}px` : undefined,
        }}
    >
        {children}
    </Box>
)

interface ApiKeyInputProps {
    /** Checkmark shown after the key is saved. */
    readonly checkmark: ReturnType<typeof useCheckmarkFade>
    /** Another vendor with a saved or typed key that this vendor's key can't be saved alongside. */
    readonly conflict?: KeyConflict
    /** Help text shown under the endpoint URL while it's being edited. */
    readonly endpointHelperText?: string
    readonly forgetKey: () => void
    readonly id: string
    readonly logo: ProviderLogo
    readonly onEndpointChange?: (vendor: LLMProvider, value: string) => void
    readonly onResultChange?: (vendor: LLMProvider, result: KeyValidationFailure | null) => void
    readonly onSave: (key: string, endpoint: string) => Promise<boolean>
    readonly onSaveUnverified?: (key: string, endpoint: string) => Promise<boolean>
    readonly onTest: (key: string, endpoint: string) => Promise<KeyValidationResult>
    readonly onValueChange?: (vendor: LLMProvider, value: string) => void
    /** Saved endpoint URL. When defined, the endpoint URL is shown, required, and saved with the key. */
    readonly persistedEndpoint?: string
    readonly persistedValue: string
    readonly placeholder: string
    /** Help shown in the info icon at the end of the key line. */
    readonly tooltip: ReactNode
    readonly vendor: LLMProvider
}

/**
 * Component for inputting an API key for a given vendor, with the ability to test the key and forget the saved key.
 * For vendors with a `persistedEndpoint`, like an LLM router, it also takes the endpoint URL that the key is tested and
 * saved with.
 */
export const ApiKeyInput: FC<ApiKeyInputProps> = ({
    checkmark,
    conflict,
    endpointHelperText,
    forgetKey,
    id,
    logo,
    onEndpointChange,
    onResultChange,
    onSave,
    onSaveUnverified,
    onTest,
    onValueChange,
    persistedEndpoint,
    persistedValue,
    placeholder,
    tooltip,
    vendor,
}) => {
    // Edits and unmounts invalidate a pending test, even if the same key is entered again.
    const ignoreTestResultRef = useRef(false)
    const [inputValue, setInputValue] = useState<string>(persistedValue ?? "")
    const [endpointValue, setEndpointValue] = useState<string>(persistedEndpoint ?? "")
    const [keyValidated, setKeyValidated] = useState<null | boolean>(null)
    const [isValidating, setIsValidating] = useState<boolean>(false)
    const [confirmationDialogOpen, setConfirmationDialogOpen] = useState<boolean>(false)
    const [showKey, setShowKey] = useState<boolean>(false)
    // The endpoint URL is shown as a line of text until the user clicks Add or Edit
    const [editingEndpoint, setEditingEndpoint] = useState<boolean>(false)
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

    const handleValueChange = (e: ReactChangeEvent<HTMLInputElement>) => {
        const newValue = e.target.value
        ignoreTestResultRef.current = true
        setKeyValidated(null)
        onResultChange?.(vendor, null)
        setInputValue(newValue)
        onValueChange?.(vendor, newValue)
    }

    const changeEndpoint = (newValue: string) => {
        if (newValue === endpointValue) {
            return
        }
        ignoreTestResultRef.current = true
        setKeyValidated(null)
        onResultChange?.(vendor, null)
        setEndpointValue(newValue)
        onEndpointChange?.(vendor, newValue)
    }

    const handleOnTest = async () => {
        setIsValidating(true)
        setKeyValidated(null)
        onResultChange?.(vendor, null)
        ignoreTestResultRef.current = false
        try {
            const result = await onTest(inputValue, endpointValue)
            if (ignoreTestResultRef.current) {
                return
            }
            setKeyValidated(result.ok)
            onResultChange?.(vendor, isKeyValidationFailure(result) ? result : null)
        } finally {
            setIsValidating(false)
        }
    }

    const isUnchanged = inputValue === persistedValue && endpointValue === (persistedEndpoint ?? "")
    const hasEndpoint = persistedEndpoint !== undefined
    // A key that can't be saved alongside another vendor's saved or typed key, shown once the user enters one
    const showConflict = conflict !== undefined && Boolean(inputValue) && inputValue !== persistedValue
    // Test needs a key, and a base URL for a provider that has one. Saved keys can be tested again.
    const canTest = Boolean(inputValue) && !isValidating && !showConflict && !(hasEndpoint && !endpointValue)
    // Save also needs the key or base URL to have changed since the last save
    const canSave = canTest && !isUnchanged

    // Sync with persisted value changes - if the persisted values change from outside
    useEffect(() => {
        setInputValue(persistedValue ?? "")
        setEndpointValue(persistedEndpoint ?? "")
        setEditingEndpoint(false)
        setKeyValidated(null)
        onResultChange?.(vendor, null)
        onValueChange?.(vendor, persistedValue ?? "")
        if (hasEndpoint) {
            onEndpointChange?.(vendor, persistedEndpoint)
        }
        return () => {
            ignoreTestResultRef.current = true
        }
    }, [hasEndpoint, persistedEndpoint, persistedValue, vendor, onEndpointChange, onResultChange, onValueChange])

    const handleClearInput = () => {
        ignoreTestResultRef.current = true
        setInputValue("")
        setKeyValidated(null)
        onResultChange?.(vendor, null)
        onValueChange?.(vendor, "")
    }

    return (
        <Box
            data-testid={`${id}-input`}
            sx={{
                display: "grid",
                // Logo, vendor name, then the key line and the rows under it
                gridTemplateColumns: "auto auto minmax(0, 1fr)",
                alignItems: "center",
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
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                }}
            >
                {renderLogo()}
            </Box>

            <FormLabel
                id={`${id}-label`}
                sx={{width: 90, flexShrink: 0}}
            >
                {vendor}
            </FormLabel>

            <Box sx={{display: "flex", flexWrap: "wrap", alignItems: "center", columnGap: 1.5, rowGap: 1, minWidth: 0}}>
                <TextField
                    aria-labelledby={`${id}-label`}
                    autoComplete="off"
                    onChange={handleValueChange}
                    placeholder={placeholder}
                    size="small"
                    slotProps={{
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
                    sx={{flex: 1}}
                    // Type depends on whether we're showing or hiding the key
                    type={showKey ? "text" : "password"}
                    value={inputValue}
                    variant="outlined"
                />
                <StatusLight
                    id={`${id}-status-light`}
                    statusValue={keyValidated === null ? "unknown" : keyValidated ? "green" : "red"}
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
                        setIsValidating(true)
                        try {
                            await onSave(inputValue, endpointValue)
                        } finally {
                            setIsValidating(false)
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
                    disabled={!persistedValue || isValidating}
                >
                    Forget
                </Button>
                {/* On the key line, so they stay level with the key when the base URL lines show below it */}
                <FadingCheckmark show={checkmark.show} />
                <Box sx={{flexShrink: 0, ml: 0.5}}>
                    <InfoTip title={tooltip} />
                </Box>
            </Box>
            {hasEndpoint && editingEndpoint ? (
                <>
                    <SubRow>
                        <TextField
                            autoComplete="off"
                            onBlur={() => changeEndpoint(normalizeEndpoint(endpointValue))}
                            onChange={(e) => changeEndpoint(e.target.value)}
                            size="small"
                            slotProps={{
                                htmlInput: {"aria-label": `${vendor} base URL`},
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
                            sx={{flex: 1}}
                            type="url"
                            value={endpointValue}
                            variant="outlined"
                        />
                        <Button
                            onClick={() => setEditingEndpoint(false)}
                            size="small"
                            variant="contained"
                        >
                            Done
                        </Button>
                    </SubRow>
                    <SubRow textInset>
                        <Typography
                            color="text.secondary"
                            variant="body2"
                        >
                            {endpointHelperText}
                        </Typography>
                    </SubRow>
                </>
            ) : null}
            {hasEndpoint && !editingEndpoint ? (
                <SubRow textInset>
                    {endpointValue && endpointValue === persistedEndpoint ? (
                        <CheckIcon
                            color="success"
                            fontSize="small"
                            titleAccess="Saved"
                        />
                    ) : null}
                    <Typography
                        color="text.secondary"
                        variant="body2"
                    >
                        Base URL
                    </Typography>
                    {endpointValue ? (
                        <Typography
                            sx={{fontFamily: "monospace", overflowWrap: "anywhere"}}
                            variant="body2"
                        >
                            {endpointValue}
                        </Typography>
                    ) : (
                        <Typography
                            color="text.secondary"
                            sx={{fontStyle: "italic"}}
                            variant="body2"
                        >
                            Not set
                        </Typography>
                    )}
                    <Button
                        aria-label={`${endpointValue ? "Edit" : "Add"} ${vendor} base URL`}
                        onClick={() => setEditingEndpoint(true)}
                        size="small"
                    >
                        {endpointValue ? "Edit" : "Add"}
                    </Button>
                </SubRow>
            ) : null}
            {showConflict ? (
                <SubRow textInset>
                    <Typography
                        color="error"
                        role="alert"
                        variant="body2"
                    >
                        {`You can't save both ${vendor} and ${conflict.vendor} keys. ` +
                            `${conflict.isSaved ? "Forget" : "Clear"} the ${conflict.vendor} key first.`}
                    </Typography>
                </SubRow>
            ) : null}
            {onSaveUnverified && canSave ? (
                <Box sx={{gridColumn: "1 / -1", display: "flex", gap: 1, justifyContent: "flex-end"}}>
                    <Button
                        onClick={() => onResultChange?.(vendor, null)}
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
