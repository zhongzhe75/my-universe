interface WizardFooterProps {
  primaryLabel: string
  onPrimary: () => void
  primaryDisabled?: boolean
  primaryTestId?: string
  secondaryLabel?: string
  onSecondary?: () => void
}

export function WizardFooter({
  primaryLabel,
  onPrimary,
  primaryDisabled = false,
  primaryTestId,
  secondaryLabel = '返回',
  onSecondary,
}: WizardFooterProps) {
  return (
    <footer className={`wizard-footer${onSecondary ? '' : ' wizard-footer--single'}`} data-testid="setup-wizard-footer">
      {onSecondary
        ? <button className="wizard-footer__secondary" type="button" onClick={onSecondary}>{secondaryLabel}</button>
        : <span aria-hidden="true" />}
      <button
        className="wizard-footer__primary"
        data-testid={primaryTestId}
        type="button"
        disabled={primaryDisabled}
        onClick={onPrimary}
      >{primaryLabel}</button>
    </footer>
  )
}
