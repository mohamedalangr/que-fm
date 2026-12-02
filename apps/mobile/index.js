import React from "react";
import { SafeAreaView, ScrollView, Text } from "react-native";
import { registerRootComponent } from "expo";
import App from "./App";

class RootErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }
  static getDerivedStateFromError(error) {
    return { error };
  }
  render() {
    if (this.state.error) {
      return (
        <SafeAreaView style={{ flex: 1, backgroundColor: "#F8FAFC", padding: 24 }}>
          <ScrollView>
            <Text style={{ fontSize: 18, fontWeight: "800", color: "#DC2626", marginBottom: 12 }}>
              Que.fm Startup Error
            </Text>
            <Text style={{ fontSize: 13, color: "#0F172A" }}>
              {String(this.state.error?.message || this.state.error)}
            </Text>
          </ScrollView>
        </SafeAreaView>
      );
    }
    return <App />;
  }
}

registerRootComponent(RootErrorBoundary);
