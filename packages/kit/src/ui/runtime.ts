// Adds the kit to the modules every frame carries.
import * as core from '../core/index';
import * as ui from './index';

const rt = (window as any).__patchwork;
rt.modules.formulast = { ...core, __esModule: true };
rt.modules['formulast/ui'] = { ...ui, __esModule: true };
