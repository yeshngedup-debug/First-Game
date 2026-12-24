import { onPhone } from './core/device';

// The game needs a computer. A phone that opens it becomes the controller instead, and loads nothing else.
if (onPhone()) location.replace(`./pad.html${location.hash}`);
else void import('./boot');
