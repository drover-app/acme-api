# Acme API

The backend for the Acme orders dashboard: orders, customers and invoices.

    pnpm install
    pnpm dev     # http://localhost:8787
    pnpm test

## Configuration

Set through environment variables. Invalid values stop the server at startup.

| Variable | Default | Meaning |
| --- | --- | --- |
| `ORDERS_RATE_LIMIT` | `60` | Requests allowed per API key in each window on `/orders` |
| `ORDERS_RATE_WINDOW_MS` | `60000` | Rate-limit window length in milliseconds |
