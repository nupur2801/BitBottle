import { useState } from 'react';
import { Elements, PaymentElement, useStripe, useElements } from '@stripe/react-stripe-js';

function PaymentFormInner({ totalLabel, onPaid, onError }) {
  const stripe = useStripe();
  const elements = useElements();
  const [processing, setProcessing] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    if (!stripe || !elements) return;

    setProcessing(true);
    onError('');

    const { error, paymentIntent } = await stripe.confirmPayment({
      elements,
      redirect: 'if_required',
      confirmParams: {
        return_url: `${window.location.origin}${window.location.pathname}?stripe_return=1`
      }
    });

    if (error) {
      onError(error.message || 'Payment failed.');
      setProcessing(false);
      return;
    }

    if (paymentIntent?.status === 'succeeded') {
      try {
        await Promise.resolve(onPaid(paymentIntent.id));
      } catch (orderErr) {
        onError(orderErr?.message || 'Order could not be saved after payment.');
      } finally {
        setProcessing(false);
      }
      return;
    }

    onError('Payment did not complete. Please try another card or method.');
    setProcessing(false);
  }

  return (
    <form className="stripePaymentForm" onSubmit={handleSubmit}>
      <div className="stripePaymentElementWrap">
        <PaymentElement />
      </div>
      <button type="submit" className="stripePaySubmit" disabled={!stripe || processing}>
        {processing ? 'Processing…' : `Pay ${totalLabel}`}
      </button>
    </form>
  );
}

/**
 * Stripe Payment Element wired to a PaymentIntent clientSecret from the backend.
 */
export function StripePaymentSection({
  clientSecret,
  stripePromise,
  totalLabel,
  onPaid,
  onError,
  onBack
}) {
  if (!clientSecret || !stripePromise) {
    return null;
  }

  return (
    <div className="stripePaymentSection">
      <Elements
        stripe={stripePromise}
        options={{
          clientSecret,
          appearance: {
            theme: 'stripe',
            variables: {
              colorPrimary: '#159c9a',
              borderRadius: '10px',
              fontFamily: 'Montserrat, system-ui, sans-serif'
            }
          }
        }}
      >
        <PaymentFormInner totalLabel={totalLabel} onPaid={onPaid} onError={onError} />
      </Elements>
      <button type="button" className="stripePaymentBack ghostCheckoutBtn" onClick={onBack}>
        ← Back to order details
      </button>
    </div>
  );
}
