import { route } from '@/wayfinder';
export const run = route('post', '/{current_team}/settings/system/{action}');
export default { run };
