/** Keep public reads and writes closed until the Business schema is validated. */
export function businessPublicStoreEnabled(): boolean {
  return process.env.NEXT_PUBLIC_VENTO_BUSINESS_CORE_ENABLED === 'true'
    && process.env.NEXT_PUBLIC_VENTO_BUSINESS_PUBLIC_STORE_ENABLED === 'true';
}
