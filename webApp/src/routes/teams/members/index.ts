import { route } from '@/wayfinder';
export const update = route('patch', '/settings/teams/{team}/members/{user}');
export const destroy = route('delete', '/settings/teams/{team}/members/{user}');
export default { destroy, update };
