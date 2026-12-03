import type { DiscoveryInterview } from './discovery/schema';
import type { MinimalEstimateInput } from './quote/estimate-input';

const pricedFeatures: Readonly<Partial<Record<string, MinimalEstimateInput['features'][number]>>> = {
  about: 'information',
  services: 'information',
  catalog: 'catalog',
  gallery: 'gallery',
  forms: 'contact',
  whatsapp: 'whatsapp',
};

/** Use the existing web calculator only when every pricing choice maps to its catalog. */
export function discoveryWebEstimateInput(document: DiscoveryInterview): MinimalEstimateInput | null {
  const confirmed = (id: string) => document.answers[id]?.status === 'confirmed' ? document.answers[id].value : null;
  const types = confirmed('solution.types');
  const modules = confirmed('solution.modules');
  const content = confirmed('web.content');
  if (!Array.isArray(types) || types.length !== 1 || (types[0] !== 'landing' && types[0] !== 'corporate')) return null;
  if (!Array.isArray(modules) || modules.length !== 1 || modules[0] !== 'web' || confirmed('web.commerce') !== false) return null;
  if (!Array.isArray(content) || content.length === 0 || content.some(choice => typeof choice !== 'string' || !Object.hasOwn(pricedFeatures, choice))) return null;

  const features = [...new Set(content.flatMap(choice => {
    const feature = pricedFeatures[String(choice)];
    return feature ? [feature] : [];
  }))];
  return {
    projectType: features.includes('catalog') ? 'catalog' : types[0] === 'landing' ? 'landing' : 'business',
    design: 'essential',
    timeline: 'flexible',
    features,
    hasOtherFunctions: false,
  };
}
