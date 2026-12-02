import { lookup as nativeLookup } from 'node:dns/promises';
import { BlockList, isIP } from 'node:net';
import { validatePublicUrl } from '@app/shared';
import { GatewayError } from './errors.ts';
import { APPROVED_HOSTS, MAX_SELECTED_SOURCES } from './operatorConfig.ts';

export type PublicLookup = (hostname: string) => Promise<readonly { address: string; family: number }[]>;
export const defaultPublicLookup: PublicLookup = hostname => nativeLookup(hostname, { all: true, verbatim: true });
const blockedV4 = new BlockList();
for (const [address, prefix] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16],
  ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16],
  ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4],
] as const) blockedV4.addSubnet(address, prefix, 'ipv4');
const globalV6 = new BlockList();
globalV6.addSubnet('2000::', 3, 'ipv6');
const blockedV6 = new BlockList();
blockedV6.addSubnet('2001::', 23, 'ipv6');
blockedV6.addSubnet('2001:db8::', 32, 'ipv6');
blockedV6.addSubnet('2002::', 16, 'ipv6');
blockedV6.addSubnet('3fff::', 20, 'ipv6');

export function isPublicAddress(address: string, family: number): boolean {
  const actual = isIP(address);
  return actual === family && (actual === 4 ? !blockedV4.check(address, 'ipv4')
    : actual === 6 && globalV6.check(address, 'ipv6') && !blockedV6.check(address, 'ipv6'));
}

export function safeCitationUrl(input: string): string {
  try {
    if (input.length > 8192) throw new Error();
    const url = new URL(validatePublicUrl(input));
    if (url.port || [...url.searchParams.keys()].some(name => /^(?:access_token|token|api[-_]?key|sig|signature|authorization)$/i.test(name))) {
      throw new Error();
    }
    return url.href;
  } catch { throw new GatewayError('PROVIDER_FAILURE'); }
}

export function approvedReaderUrls(inputs: readonly string[]): readonly string[] {
  if (inputs.length < 1 || inputs.length > MAX_SELECTED_SOURCES) throw new GatewayError('VALIDATION_ERROR');
  const urls = inputs.map(input => {
    const canonical = safeCitationUrl(input);
    const url = new URL(canonical);
    if (url.protocol !== 'https:' || !APPROVED_HOSTS.includes(url.hostname)) throw new GatewayError('GATEWAY_UNAVAILABLE');
    return canonical;
  });
  if (new Set(urls).size !== urls.length) throw new GatewayError('VALIDATION_ERROR');
  return Object.freeze(urls);
}

export async function assertPublicDestinations(inputs: readonly string[], lookup: PublicLookup = defaultPublicLookup): Promise<readonly string[]> {
  const urls = approvedReaderUrls(inputs);
  for (const hostname of new Set(urls.map(url => new URL(url).hostname))) {
    let addresses: Awaited<ReturnType<PublicLookup>>;
    try { addresses = await lookup(hostname); }
    catch { throw new GatewayError('GATEWAY_UNAVAILABLE'); }
    if (!Array.isArray(addresses) || addresses.length === 0 || addresses.length > 100
      || addresses.some(entry => !entry || !isPublicAddress(entry.address, entry.family))) throw new GatewayError('GATEWAY_UNAVAILABLE');
  }
  return urls;
}