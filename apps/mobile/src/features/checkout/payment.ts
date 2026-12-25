import { createStore } from '@/utils/store';

/** The way to pay picked for this order: a saved card's id, or 'google-pay', 'net-banking' or 'cod'. */
const store = createStore('', '');

export const usePaymentChoice = () => store.useValue();
export const selectPayment = (id: string) => store.set(id);
