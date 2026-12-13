import { route } from '@/wayfinder';
export const index = route('get', '/{current_team}/seo');
export const check = route('post', '/{current_team}/seo/check');
export const show = route('get', '/{current_team}/seo/checks/{check}');
export const analyze = route('post', '/{current_team}/seo/analyze');
export const schema = route('post', '/{current_team}/seo/schema');
export default { analyze, check, index, schema, show };
