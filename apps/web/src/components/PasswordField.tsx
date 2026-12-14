import { useState } from 'react';
import { IconButton, InputAdornment, TextField, type TextFieldProps } from '@mui/material';
import ShowIcon from '@mui/icons-material/VisibilityRounded';
import HideIcon from '@mui/icons-material/VisibilityOffRounded';
import { useI18n } from '../i18n';

/** A password box with an eye to show or hide what was typed. */
export default function PasswordField(props: TextFieldProps) {
  const { c } = useI18n();
  const [show, setShow] = useState(false);
  const { slotProps, ...rest } = props;
  const sp = (slotProps ?? {}) as Record<string, object>;
  return (
    <TextField {...rest} type={show ? 'text' : 'password'}
      slotProps={{ ...sp, htmlInput: { dir: 'ltr', ...(sp.htmlInput ?? {}) }, input: { ...(sp.input ?? {}), endAdornment: (
        <InputAdornment position="end">
          <IconButton onClick={() => setShow((x) => !x)} edge="end" aria-label={show ? c.acct.hidePassword : c.acct.showPassword} data-testid="toggle-password">
            {show ? <HideIcon /> : <ShowIcon />}
          </IconButton>
        </InputAdornment>) } }} />
  );
}
