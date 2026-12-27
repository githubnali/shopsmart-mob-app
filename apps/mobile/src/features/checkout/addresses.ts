import { createServerStore } from '@/utils/serverStore';

/** The saved addresses on the server (/v1/addresses). */
export type Address = {
  id: string;
  /** "Work", "Home" or a name the person chose. */
  label: string;
  recipient: string;
  /** Ten digits without +91. */
  phone: string;
  street: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  /** The next order goes here. At most one address has this. */
  selected: boolean;
};
export type AddressDetails = Omit<Address, 'id' | 'selected'>;

export const MAX_ADDRESSES = 10;

/** The server keeps phone numbers with the country code. */
const CODE = '+91';

export const addressStore = createServerStore(
  '/addresses',
  ({ items }: { items: Address[] }): Address[] =>
    items.map((address) => ({ ...address, phone: address.phone.replace(CODE, '') })),
);

const none: Address[] = [];

/** All saved addresses, and the one the next order goes to. */
export function useAddresses() {
  const addresses = addressStore.useState().value ?? none;
  return { addresses, selected: addresses.find((address) => address.selected) };
}

export const getSelectedAddress = () => addressStore.get()?.find((address) => address.selected);

const toServer = (details: AddressDetails) => ({ ...details, phone: CODE + details.phone });

// These throw an ApiProblem with a message for the person.
/** Saves an address and selects it for the next order. */
export const addAddress = (details: AddressDetails) => addressStore.send('POST', '', toServer(details));
export const editAddress = (id: string, details: AddressDetails) =>
  addressStore.send('PUT', `/${id}`, toServer(details));
export const selectAddress = (id: string) => addressStore.send('POST', `/${id}/select`);
export const deleteAddress = (id: string) => addressStore.send('DELETE', `/${id}`);

/** "Work 💼" */
export const addressTitle = (address: Address) => (address.label === 'Work' ? 'Work 💼' : address.label);

export const addressLines = (address: Address) =>
  `${address.street} ${address.city} ${address.state}\n${address.country} - ${address.postalCode}`;
