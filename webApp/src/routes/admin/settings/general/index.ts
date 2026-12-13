import { route } from '@/wayfinder';
export const update = route('patch', '/{current_team}/settings/general');
export default { update };
