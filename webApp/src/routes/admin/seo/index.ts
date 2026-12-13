import { route } from '@/wayfinder';
import checksGroup from './checks';
export const index = route('get', '/{current_team}/seo');
export const check = route('post', '/{current_team}/seo/check');
export const analyze = route('post', '/{current_team}/seo/analyze');
export const schema = route('post', '/{current_team}/seo/schema');
export const checks = checksGroup;
export default { analyze, check, checks, index, schema };
