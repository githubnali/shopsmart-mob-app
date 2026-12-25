import { createStore } from '@/utils/store';

/** TEST STAND-IN for the saved addresses (/v1/me/addresses). */
export type Address = {
  id: string;
  /** "Work", "Home" or a name the person chose. */
  label: string;
  recipient: string;
  phone: string;
  street: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
};

export const MAX_ADDRESSES = 10;

const sample = {
  recipient: 'Kyle Garrick',
  phone: '9876543210',
  street: '550 Hickpoochee Ave',
  city: 'LaBelle',
  state: 'Florida',
  postalCode: '33935',
  country: 'United States',
};

const store = createStore<{ list: Address[]; selectedId?: string }>(
  {
    list: [
      { id: 'a1', label: 'Work', ...sample },
      { id: 'a2', label: 'Home', ...sample },
      { id: 'a3', label: 'Anuj Dubey', ...sample, recipient: 'Anuj Dubey' },
    ],
    selectedId: 'a1',
  },
  { list: [] },
);

const findSelected = ({ list, selectedId }: { list: Address[]; selectedId?: string }) =>
  list.find((address) => address.id === selectedId);

/** All saved addresses, and the one the next order goes to. */
export function useAddresses() {
  const value = store.useValue();
  return { addresses: value.list, selected: findSelected(value) };
}

export const getSelectedAddress = () => findSelected(store.get());

export const selectAddress = (selectedId: string) => store.set({ ...store.get(), selectedId });

/** Saves an address and selects it for the next order. */
export async function addAddress(address: Omit<Address, 'id'>): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 500));
  const id = `a${Date.now()}`;
  store.set({ list: [...store.get().list, { ...address, id }], selectedId: id });
}

/** "Work 💼" */
export const addressTitle = (address: Address) => (address.label === 'Work' ? 'Work 💼' : address.label);

export const addressLines = (address: Address) =>
  `${address.street} ${address.city} ${address.state}\n${address.country} - ${address.postalCode}`;
