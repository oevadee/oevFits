import { Button, type ButtonProps } from 'oev-design-system/web';
import { type ComponentProps, useRef } from 'react';

/** A button that opens the file picker. A real button, so that the keyboard reaches it. */
export function FileButton({ label, capture, onFile, ...look }: {
  label: string; onFile: (file: File) => void;
} & Pick<ComponentProps<'input'>, 'capture'> & Pick<ButtonProps, 'variant' | 'small' | 'loading' | 'disabled'>) {
  const picker = useRef<HTMLInputElement>(null);
  return (
    <>
      <Button {...look} label={label} onPress={() => picker.current?.click()} />
      <input ref={picker} type="file" accept="image/*" capture={capture} hidden aria-label={label} onChange={(event) => {
        const file = event.target.files?.[0];
        // So that choosing the same file again counts too.
        event.target.value = '';
        if (file) onFile(file);
      }} />
    </>
  );
}
