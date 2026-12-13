import { route } from '@/wayfinder';
export const update = route('patch', '/{current_team}/settings/seo');
export const generate = route('post', '/{current_team}/settings/seo/generate/{type}');
export default { generate, update };
