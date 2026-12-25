from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import IntegrityError, transaction
from rest_framework import serializers
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer

from accounts.models import User
from accounts.validators import validate_phone_number


class CustomerRegistrationSerializer(serializers.Serializer):
    full_name = serializers.CharField(max_length=160, trim_whitespace=True)
    email = serializers.EmailField(max_length=254)
    phone_number = serializers.CharField(max_length=32, validators=[validate_phone_number])
    password = serializers.CharField(write_only=True, trim_whitespace=False)

    def validate_full_name(self, value):
        if not value.strip():
            raise serializers.ValidationError('Enter your full name.')
        return value.strip()

    def validate_email(self, value):
        email = value.strip().lower()
        if User.objects.filter(email__iexact=email).exists():
            raise serializers.ValidationError('An account with this email already exists.')
        return email

    def validate(self, attrs):
        user = User(email=attrs['email'], full_name=attrs['full_name'])
        try:
            validate_password(attrs['password'], user=user)
        except DjangoValidationError as exc:
            raise serializers.ValidationError({'password': exc.messages}) from exc
        return attrs

    def create(self, validated_data):
        try:
            with transaction.atomic():
                return User.objects.create_user(
                    email=validated_data['email'],
                    full_name=validated_data['full_name'],
                    phone_number=validated_data['phone_number'],
                    password=validated_data['password'],
                    role=User.Role.CUSTOMER,
                )
        except IntegrityError as exc:
            raise serializers.ValidationError(
                {'email': 'An account with this email already exists.'}
            ) from exc


class EmailTokenObtainPairSerializer(TokenObtainPairSerializer):
    pass


class UserProfileSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = (
            'id',
            'email',
            'full_name',
            'phone_number',
            'role',
            'account_status',
            'created_at',
            'updated_at',
        )
        read_only_fields = ('id', 'email', 'role', 'account_status', 'created_at', 'updated_at')


class PasswordChangeSerializer(serializers.Serializer):
    old_password = serializers.CharField(write_only=True, trim_whitespace=False)
    new_password = serializers.CharField(write_only=True, trim_whitespace=False)

    def validate_new_password(self, value):
        try:
            validate_password(value, user=self.context['request'].user)
        except DjangoValidationError as exc:
            raise serializers.ValidationError(exc.messages) from exc
        return value


class PasswordResetRequestSerializer(serializers.Serializer):
    email = serializers.EmailField(max_length=254)

    def validate_email(self, value):
        return value.strip().lower()


class PasswordResetConfirmSerializer(serializers.Serializer):
    uid = serializers.CharField()
    token = serializers.CharField()
    new_password = serializers.CharField(write_only=True, trim_whitespace=False)

    def validate_new_password(self, value):
        try:
            validate_password(value, user=self.context['user'])
        except DjangoValidationError as exc:
            raise serializers.ValidationError(exc.messages) from exc
        return value
