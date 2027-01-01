import { serve } from '../../apps/server/src/serve';
import { vercelConfig } from './adapter';

serve(vercelConfig(process.env));
