
from rest_framework_simplejwt.authentication import JWTAuthentication
from rest_framework_simplejwt.exceptions import InvalidToken
from apps.accounts.models import User


class CustomUserJWTAuthentication(JWTAuthentication):

    def get_user(self, validated_token):
        user_id = validated_token.get("user_id")

        if not user_id:
            raise InvalidToken("Token contained no recognizable user identification.")

        try:
            return User.objects.get(id=user_id)
        except User.DoesNotExist:
            raise InvalidToken("User not found.")
