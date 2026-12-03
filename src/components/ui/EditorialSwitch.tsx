import React from 'react';
import * as Switch from '@radix-ui/react-switch';

interface EditorialSwitchProps {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  ariaLabel?: string;
}

export const EditorialSwitch: React.FC<EditorialSwitchProps> = ({
  checked,
  onCheckedChange,
  ariaLabel,
}) => {
  return (
    <Switch.Root
      checked={checked}
      onCheckedChange={onCheckedChange}
      aria-label={ariaLabel}
      className="relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full bg-white/15 p-0.5 transition-colors focus:outline-none data-[state=checked]:bg-white"
    >
      <Switch.Thumb className="block h-4 w-4 translate-x-0 rounded-full bg-white/85 transition-transform data-[state=checked]:translate-x-4 data-[state=checked]:bg-black" />
    </Switch.Root>
  );
};
