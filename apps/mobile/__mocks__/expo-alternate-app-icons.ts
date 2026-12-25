// Jest has no native module for this. Keeps the current icon name so tests can check switches.
let current: string | null = null;

export const supportsAlternateIcons = true;
export const getAppIconName = jest.fn(() => current);
export const setAlternateAppIcon = jest.fn(async (name: string | null) => {
  current = name;
  return name;
});
export const resetAppIcon = jest.fn(async () => {
  current = null;
});
