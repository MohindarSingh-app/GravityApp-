import { useNavigation } from '@react-navigation/native';
import { AuthCanvas, AuthSwitch } from '../../../components/AuthCanvas';
import { Button } from '../../../components/Button';

export function WelcomeScreen() {
  const navigation = useNavigation();

  return (
    <AuthCanvas
      variant="welcome"
      kicker="INDUSTRIAL SERVICES, MADE SIMPLE"
      headline="Get expert help for your factory."
      detail="Book repairs, manage service visits, and find the right parts—all in one place."
    >
      <Button title="Get Started" pill onPress={() => navigation.navigate('Register')} />
      <AuthSwitch
        lead="Already registered?"
        action="Sign In"
        onPress={() => navigation.navigate('Login')}
      />
    </AuthCanvas>
  );
}
