import { route } from '@/wayfinder';
export const update = route('patch', '/{current_team}/settings/storage');
export default { update };
