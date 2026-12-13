import { route } from '@/wayfinder';
export const settings = route('patch', '/{current_team}/settings/backups/settings');
export const run = route('post', '/{current_team}/settings/backups/run');
export const destroy = route('delete', '/{current_team}/settings/backups/{backup}');
export const download = route('get', '/{current_team}/settings/backups/{backup}/download');
export default { destroy, download, run, settings };
