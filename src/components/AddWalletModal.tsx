import React, { useState } from 'react';
import { Globe2 } from 'lucide-react';
import { WalletData } from '../types/khata';
import { makeUuid, MIGRANT_CURRENCIES, toNum } from '../lib/khataEngine';
import {
  FormActions,
  FormError,
  FormField,
  formInputCls,
  FormModal,
  formSelectCls,
} from './FormPrimitives';

interface AddWalletModalProps {
  open: boolean;
  existingCurrencies: string[];
  onAdd: (wallet: WalletData, countryName: string) => void;
  onClose: () => void;
}

export const AddWalletModal: React.FC<AddWalletModalProps> = ({
  open,
  existingCurrencies,
  onAdd,
  onClose,
}) => {
  const suggestions = MIGRANT_CURRENCIES.filter((c) => !existingCurrencies.includes(c.code));
  const [selectedCode, setSelectedCode] = useState(suggestions[0]?.code || 'AED');
  const [customCode, setCustomCode] = useState('');
  const [customCountry, setCustomCountry] = useState('');
  const [role, setRole] = useState<'migrant' | 'home' | 'travel'>('migrant');
  const [openingBalance, setOpeningBalance] = useState('0.00');
  const [error, setError] = useState('');

  if (!open) return null;

  const isCustom = selectedCode === 'CUSTOM';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const code = (isCustom ? customCode : selectedCode).trim().toUpperCase();
    if (!code || code.length < 3 || code.length > 5) {
      setError('Enter a valid 3–5 letter currency code (e.g. AED, QAR, OMR).');
      return;
    }
    if (existingCurrencies.includes(code)) {
      setError(`${code} wallet already exists. Switch to it from the header.`);
      return;
    }

    const preset = MIGRANT_CURRENCIES.find((c) => c.code === code);
    const countryCode = isCustom
      ? customCountry.trim().slice(0, 2).toUpperCase() || code.slice(0, 2)
      : preset?.countryCode || code.slice(0, 2);
    const countryName = isCustom ? customCountry.trim() || code : preset?.countryName || code;

    onAdd(
      {
        uuid: makeUuid(),
        currency_code: code,
        opening_balance: toNum(openingBalance).toFixed(2),
        country_code: countryCode,
        country_role: role,
        closed: false,
      },
      countryName
    );
    setCustomCode('');
    setCustomCountry('');
    setOpeningBalance('0.00');
    onClose();
  };

  return (
    <FormModal
      title="Add Currency Wallet"
      subtitle="Kept strictly separate from other currencies"
      icon={<Globe2 className="h-4 w-4 text-fuchsia-300" />}
      onClose={onClose}
      onSubmit={handleSubmit}
      footer={<FormActions onCancel={onClose} submitLabel="Create Wallet" tone="gradient" />}
    >
      <FormField label="Currency" required>
        <select
          value={selectedCode}
          onChange={(e) => {
            setSelectedCode(e.target.value);
            setError('');
          }}
          className={formSelectCls}
        >
          {suggestions.map((c) => (
            <option key={c.code} value={c.code}>
              {c.code} — {c.name} ({c.countryName})
            </option>
          ))}
          <option value="CUSTOM">Custom currency code…</option>
        </select>
      </FormField>

      {isCustom && (
        <div className="grid grid-cols-2 gap-3">
          <FormField label="Currency Code" required>
            <input
              type="text"
              maxLength={5}
              value={customCode}
              onChange={(e) => setCustomCode(e.target.value.toUpperCase())}
              placeholder="e.g. TRY"
              className={`${formInputCls} font-mono uppercase`}
            />
          </FormField>
          <FormField label="Country Name">
            <input
              type="text"
              value={customCountry}
              onChange={(e) => setCustomCountry(e.target.value)}
              placeholder="e.g. Turkey"
              className={formInputCls}
            />
          </FormField>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3">
        <FormField label="Wallet Role">
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as typeof role)}
            className={formSelectCls}
          >
            <option value="migrant">Work / Abroad</option>
            <option value="home">Home Country</option>
            <option value="travel">Travel / Other</option>
          </select>
        </FormField>
        <FormField label="Opening Balance">
          <input
            type="number"
            step="0.01"
            value={openingBalance}
            onChange={(e) => setOpeningBalance(e.target.value)}
            className={`${formInputCls} tabular-nums`}
          />
        </FormField>
      </div>

      <FormError message={error} />
    </FormModal>
  );
};
