import { useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import { marketplaceApi } from '../../../api/resources';
import { AppBar } from '../../../components/AppBar';
import { Banner } from '../../../components/Banner';
import { Button } from '../../../components/Button';
import { Glyph } from '../../../components/Glyph';
import { Screen } from '../../../components/Screen';
import { Card } from '../../../components/ui/Card';
import { useTheme } from '../../../theme/ThemeContext';
import { getErrorMessage } from '../../../utils/errors';
import { money } from './marketplaceView';

export function MarketplaceConfirmedScreen() {
  const navigation = useNavigation();
  const route = useRoute();
  const { colors, radius, type } = useTheme();
  const [result, setResult] = useState((route.params && route.params.result) || {});
  const [checkingPayment, setCheckingPayment] = useState(false);
  const [error, setError] = useState('');
  const order = result.order || result;
  const orderId = order.orderNumber || order.id || result.orderId || 'Pending';
  const total = order.total || result.total || (result.payment && result.payment.amount);
  const payment = result.payment || order.payment || {};
  const isDemo = Boolean(result.sandbox || payment.sandbox || payment.demo);
  const isPaid = payment.status === 'paid' || payment.status === 'succeeded' || isDemo;
  const isFailed = payment.status === 'failed' || order.status === 'payment_failed';
  const siteName = order.siteName
    || (order.shippingAddress && order.shippingAddress.siteName)
    || 'Selected site';

  async function checkPaymentStatus() {
    if (!order.id) return;
    setCheckingPayment(true);
    setError('');
    try {
      const currentOrder = await marketplaceApi.order(order.id);
      setResult((current) => ({ ...current, order: currentOrder, payment: currentOrder.payment }));
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setCheckingPayment(false);
    }
  }

  async function openPaymentLink() {
    if (!payment.paymentUrl) return;
    setError('');
    try {
      await Linking.openURL(payment.paymentUrl);
    } catch (_err) {
      setError('The payment link could not be opened. Try again from My Orders.');
    }
  }

  function goDashboard() {
    const parent = navigation.getParent();
    if (parent) parent.navigate('Dashboard');
    else navigation.navigate('Dashboard');
  }

  return (
    <Screen header={<AppBar title={isPaid ? 'Order Confirmed' : isFailed ? 'Payment Failed' : 'Payment Pending'} onBack={goDashboard} />} headerColor={colors.background}>
      <Banner message={error || (result.message && !isDemo ? result.message : '')} tone={error ? 'error' : 'info'} />
      <View style={styles.wrap}>
        <View style={[styles.icon, { backgroundColor: colors.successSurface, borderRadius: radius.pill }]}>
          <Glyph name="box" color={colors.success} size={28} />
        </View>
        <Text style={[type.display, { color: colors.text, textAlign: 'center' }]}>
          {isDemo ? 'Demo Order Created' : isPaid ? 'Order Confirmed!' : isFailed ? 'Payment Failed' : 'Payment Pending'}
        </Text>
        <Text style={[type.body, { color: colors.textSecondary, textAlign: 'center' }]}>
          Order ID: {typeof orderId === 'string' && orderId.startsWith('#') ? orderId : `#${orderId}`}
        </Text>
        <Text style={[type.small, { color: colors.textSecondary, textAlign: 'center' }]}>
          {isDemo
            ? 'No money was charged in demo mode.'
            : isPaid
              ? 'Payment was received and your supplier can process the order.'
              : isFailed
                ? 'No payment was collected. Add the products to your cart and try again.'
                : 'Complete payment in Razorpay. The order is confirmed only after capture.'}
        </Text>
      </View>
      <Card>
        <View style={styles.row}>
          <Text style={[type.small, { color: colors.textTertiary }]}>{isPaid ? 'Total Paid' : 'Order Total'}</Text>
          <Text style={[type.heading, { color: isPaid ? colors.success : colors.text }]}>{money(total, order.currency || 'INR')}</Text>
        </View>
        <View style={styles.row}>
          <Text style={[type.small, { color: colors.textTertiary }]}>Delivery To</Text>
          <Text style={type.heading}>{siteName}</Text>
        </View>
        {isDemo && payment.reference ? (
          <Text style={[type.small, { color: colors.warning }]}>
            Demo reference: {payment.reference}
          </Text>
        ) : null}
      </Card>
      {!isDemo && !isPaid && !isFailed ? (
        <View style={styles.paymentActions}>
          {payment.paymentUrl ? (
            <Button title="Open Payment Link" variant="success" onPress={openPaymentLink} />
          ) : null}
          <Button
            title="Check Payment Status"
            variant="outline"
            loading={checkingPayment}
            onPress={checkPaymentStatus}
          />
        </View>
      ) : null}
      <View style={styles.actions}>
        <View style={styles.cell}>
          <Button title="Dashboard" variant="success" onPress={goDashboard} />
        </View>
        <View style={styles.cell}>
          <Button title="My Orders" variant="outline" onPress={() => navigation.replace('MarketplaceOrders')} />
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    gap: 8,
    paddingVertical: 12,
  },
  icon: {
    width: 72,
    height: 72,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 6,
    gap: 8,
  },
  actions: {
    flexDirection: 'row',
    gap: 8,
  },
  paymentActions: {
    gap: 8,
  },
  cell: {
    flex: 1,
  },
});
