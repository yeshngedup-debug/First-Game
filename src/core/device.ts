/** Phones and tablets make a good controller, but the game itself needs a computer. */
export const onPhone = () => {
  const ua = navigator.userAgent;
  if (/Android|iPhone|iPad|iPod|Mobile/i.test(ua)) return true;
  // iPads say they are Macs, but no Mac has a touch screen.
  if (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) return true;
  return matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches;
};
