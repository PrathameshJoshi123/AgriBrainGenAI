import AsyncStorage from "@react-native-async-storage/async-storage";
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";

export interface User {
  id: string;
  name: string;
  phone: string;
  location: string;
}

interface AuthContextType {
  user: User | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (phone: string, password: string) => Promise<boolean>;
  signup: (userData: SignupData) => Promise<boolean>;
  logout: () => Promise<void>;
  updateUser: (userData: Partial<User>) => Promise<void>;
}

export interface SignupData {
  name: string;
  phone: string;
  location: string;
  password: string;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const AUTH_STORAGE_KEY = "@agribrain_auth";
const USERS_STORAGE_KEY = "@agribrain_users";

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Load user from storage on app start
  useEffect(() => {
    loadStoredUser();
  }, []);

  const loadStoredUser = async () => {
    try {
      const storedUser = await AsyncStorage.getItem(AUTH_STORAGE_KEY);
      if (storedUser) {
        setUser(JSON.parse(storedUser));
      }
    } catch (error) {
      console.error("Failed to load user:", error);
    } finally {
      setIsLoading(false);
    }
  };

  const login = useCallback(
    async (phone: string, password: string): Promise<boolean> => {
      try {
        // Get stored users
        const usersData = await AsyncStorage.getItem(USERS_STORAGE_KEY);
        const users: (User & { password: string })[] = usersData
          ? JSON.parse(usersData)
          : [];

        // Find user by phone
        const foundUser = users.find((u) => u.phone === phone);

        if (!foundUser) {
          return false;
        }

        // Simple password check (in production, use proper hashing)
        if (foundUser.password !== password) {
          return false;
        }

        // Remove password before storing in context
        const { password: _, ...userWithoutPassword } = foundUser;
        setUser(userWithoutPassword);
        await AsyncStorage.setItem(
          AUTH_STORAGE_KEY,
          JSON.stringify(userWithoutPassword)
        );

        return true;
      } catch (error) {
        console.error("Login error:", error);
        return false;
      }
    },
    []
  );

  const signup = useCallback(async (userData: SignupData): Promise<boolean> => {
    try {
      // Get existing users
      const usersData = await AsyncStorage.getItem(USERS_STORAGE_KEY);
      const users: (User & { password: string })[] = usersData
        ? JSON.parse(usersData)
        : [];

      // Check if phone already exists
      const existingUser = users.find((u) => u.phone === userData.phone);

      if (existingUser) {
        return false;
      }

      // Create new user
      const newUser: User & { password: string } = {
        id: Date.now().toString(),
        name: userData.name,
        phone: userData.phone,
        location: userData.location,
        password: userData.password,
      };

      // Save to users list
      users.push(newUser);
      await AsyncStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(users));

      // Login the new user
      const { password: _, ...userWithoutPassword } = newUser;
      setUser(userWithoutPassword);
      await AsyncStorage.setItem(
        AUTH_STORAGE_KEY,
        JSON.stringify(userWithoutPassword)
      );

      return true;
    } catch (error) {
      console.error("Signup error:", error);
      return false;
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      await AsyncStorage.removeItem(AUTH_STORAGE_KEY);
      setUser(null);
    } catch (error) {
      console.error("Logout error:", error);
    }
  }, []);

  const updateUser = useCallback(
    async (userData: Partial<User>) => {
      if (!user) return;

      try {
        const updatedUser = { ...user, ...userData };
        setUser(updatedUser);
        await AsyncStorage.setItem(
          AUTH_STORAGE_KEY,
          JSON.stringify(updatedUser)
        );

        // Also update in users list
        const usersData = await AsyncStorage.getItem(USERS_STORAGE_KEY);
        const users: (User & { password: string })[] = usersData
          ? JSON.parse(usersData)
          : [];

        const userIndex = users.findIndex((u) => u.id === user.id);
        if (userIndex !== -1) {
          users[userIndex] = { ...users[userIndex], ...userData };
          await AsyncStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(users));
        }
      } catch (error) {
        console.error("Update user error:", error);
      }
    },
    [user]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        isAuthenticated: !!user,
        login,
        signup,
        logout,
        updateUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
