from django.contrib.auth.base_user import AbstractBaseUser, BaseUserManager
from django.contrib.auth.models import PermissionsMixin
from django.db import models
from django.db.models import Q

from accounts.validators import validate_phone_number


class UserManager(BaseUserManager):
    use_in_migrations = True

    def create_user(self, email, full_name, password=None, **extra_fields):
        if not email:
            raise ValueError('An email address is required.')
        if not full_name:
            raise ValueError('A full name is required.')
        full_name = full_name.strip()
        if not full_name:
            raise ValueError('A full name is required.')

        user = self.model(
            email=self.normalize_email(email).strip().lower(),
            full_name=full_name,
            **extra_fields,
        )
        if password:
            user.set_password(password)
        else:
            user.set_unusable_password()
        user.save(using=self._db)
        return user

    def create_superuser(self, email, full_name, password, **extra_fields):
        if not password:
            raise ValueError('A password is required for a superuser.')
        extra_fields.setdefault('role', User.Role.ADMIN)
        extra_fields.setdefault('account_status', User.AccountStatus.ACTIVE)
        extra_fields.setdefault('is_staff', True)
        extra_fields.setdefault('is_superuser', True)

        if extra_fields['is_staff'] is not True:
            raise ValueError('A superuser must have is_staff=True.')
        if extra_fields['is_superuser'] is not True:
            raise ValueError('A superuser must have is_superuser=True.')
        if extra_fields['role'] != User.Role.ADMIN:
            raise ValueError('A superuser must have the administrator role.')

        return self.create_user(email, full_name, password, **extra_fields)


class User(AbstractBaseUser, PermissionsMixin):
    class Role(models.TextChoices):
        CUSTOMER = 'CUSTOMER', 'Customer'
        ADMIN = 'ADMIN', 'Administrator'

    class AccountStatus(models.TextChoices):
        ACTIVE = 'ACTIVE', 'Active'
        SUSPENDED = 'SUSPENDED', 'Suspended'
        CLOSED = 'CLOSED', 'Closed'

    email = models.EmailField(max_length=254, unique=True)
    full_name = models.CharField(max_length=160)
    phone_number = models.CharField(
        max_length=32,
        blank=True,
        validators=[validate_phone_number],
    )
    role = models.CharField(max_length=12, choices=Role.choices, default=Role.CUSTOMER)
    account_status = models.CharField(
        max_length=12,
        choices=AccountStatus.choices,
        default=AccountStatus.ACTIVE,
    )
    is_staff = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    objects = UserManager()

    USERNAME_FIELD = 'email'
    REQUIRED_FIELDS = ['full_name']

    class Meta:
        indexes = [
            models.Index(fields=['role', 'account_status'], name='user_role_status_idx'),
        ]
        constraints = [
            models.CheckConstraint(
                condition=Q(role__in=['CUSTOMER', 'ADMIN']),
                name='account_role_valid',
            ),
            models.CheckConstraint(
                condition=Q(account_status__in=['ACTIVE', 'SUSPENDED', 'CLOSED']),
                name='account_status_valid',
            ),
        ]

    @property
    def is_active(self):
        return self.account_status == self.AccountStatus.ACTIVE

    @is_active.setter
    def is_active(self, value):
        self.account_status = (
            self.AccountStatus.ACTIVE if value else self.AccountStatus.SUSPENDED
        )

    def clean(self):
        super().clean()
        if self.email:
            self.email = self.email.strip().lower()
        if self.full_name:
            self.full_name = self.full_name.strip()

    def __str__(self):
        return self.email
