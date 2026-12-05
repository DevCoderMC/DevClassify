#!/usr/bin/env bash
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
work="$root/.tmp-samples"
fixtures="$root/tests/fixtures"
src="$work/src"
out="$work/classes"

rm -rf "$work"
mkdir -p "$src/demo" "$src/obf" "$out" "$fixtures"

cat > "$src/demo/Calculator.java" <<'JAVA'
package demo;

import java.util.ArrayList;
import java.util.List;

public class Calculator {
    private final List<String> history = new ArrayList<>();

    public int add(int a, int b) {
        int result = a + b;
        history.add(a + " + " + b + " = " + result);
        return result;
    }

    public long factorial(int n) {
        if (n < 0) {
            throw new IllegalArgumentException("negative: " + n);
        }
        long value = 1;
        for (int i = 2; i <= n; i++) {
            value *= i;
        }
        return value;
    }

    public int classify(int value) {
        switch (value) {
            case 0:
                return 0;
            case 1:
            case 2:
                return 1;
            default:
                if (value < 0) {
                    return -1;
                }
                return 2;
        }
    }

    public int sum(int[] values) {
        int total = 0;
        for (int value : values) {
            total += value;
        }
        return total;
    }

    public String safeDivide(int a, int b) {
        try {
            return String.valueOf(a / b);
        } catch (ArithmeticException error) {
            return "error: " + error.getMessage();
        } finally {
            history.add("divide");
        }
    }

    public List<String> getHistory() {
        return history;
    }
}
JAVA

cat > "$src/demo/Shape.java" <<'JAVA'
package demo;

public abstract class Shape implements Comparable<Shape> {
    protected final String name;

    protected Shape(String name) {
        this.name = name;
    }

    public abstract double area();

    public String getName() {
        return name;
    }

    @Override
    public int compareTo(Shape other) {
        return Double.compare(area(), other.area());
    }
}
JAVA

cat > "$src/demo/Circle.java" <<'JAVA'
package demo;

public class Circle extends Shape {
    private final double radius;

    public Circle(double radius) {
        super("circle");
        this.radius = radius;
    }

    @Override
    public double area() {
        return Math.PI * radius * radius;
    }

    public double getRadius() {
        return radius;
    }
}
JAVA

cat > "$src/demo/Color.java" <<'JAVA'
package demo;

public enum Color {
    RED("#ff0000", 1),
    GREEN("#00ff00", 2),
    BLUE("#0000ff", 3);

    private final String hex;
    private final int order;

    Color(String hex, int order) {
        this.hex = hex;
        this.order = order;
    }

    public String getHex() {
        return hex;
    }

    public int getOrder() {
        return order;
    }

    public static Color byHex(String hex) {
        for (Color color : values()) {
            if (color.hex.equals(hex)) {
                return color;
            }
        }
        return null;
    }
}
JAVA

cat > "$src/demo/Point.java" <<'JAVA'
package demo;

public record Point(int x, int y) {
    public Point {
        if (x < 0 || y < 0) {
            throw new IllegalArgumentException("negative coordinate");
        }
    }

    public int manhattan() {
        return x + y;
    }
}
JAVA

cat > "$src/demo/Outer.java" <<'JAVA'
package demo;

public class Outer {
    private int value;

    public Outer(int value) {
        this.value = value;
    }

    public class Inner {
        public int doubled() {
            return value * 2;
        }
    }

    public static class Nested {
        public String hello() {
            return "nested";
        }
    }

    public Inner makeInner() {
        return new Inner();
    }
}
JAVA

cat > "$src/demo/Main.java" <<'JAVA'
package demo;

import java.util.ArrayList;
import java.util.List;
import java.util.function.IntUnaryOperator;
import java.util.stream.Collectors;

public class Main {
    public static void main(String[] args) {
        Calculator calculator = new Calculator();
        System.out.println(calculator.add(2, 3));
        System.out.println(calculator.factorial(5));
        System.out.println(calculator.classify(2));
        System.out.println(calculator.safeDivide(10, 0));

        List<Shape> shapes = new ArrayList<>();
        shapes.add(new Circle(1.5));
        shapes.add(new Circle(2.0));
        shapes.sort(null);
        for (Shape shape : shapes) {
            System.out.println(shape.getName() + ": " + shape.area());
        }

        IntUnaryOperator triple = value -> value * 3;
        System.out.println(triple.applyAsInt(4));

        List<String> names = shapes.stream().map(Shape::getName).collect(Collectors.toList());
        System.out.println(names);

        Outer outer = new Outer(21);
        System.out.println(outer.makeInner().doubled());
        System.out.println(new Outer.Nested().hello());
    }
}
JAVA

cat > "$src/obf/a.java" <<'JAVA'
package obf;

public class a {
    private String a;
    private int b;

    public a(String a, int b) {
        this.a = a;
        this.b = b;
    }

    public String a() {
        return a;
    }

    public int b() {
        return b;
    }

    public int a(int x) {
        int y = x + b;
        if (y > 10) {
            y = y * 2;
        }
        return y;
    }
}
JAVA

cat > "$src/obf/b.java" <<'JAVA'
package obf;

public class b extends a {
    public b() {
        super("b", 4);
    }

    @Override
    public int a(int x) {
        return super.a(x) + 1;
    }
}
JAVA

javac --release 17 -g -d "$out" $(find "$src" -name '*.java' | sort)

jar --create --file "$fixtures/sample-basic.jar" --main-class demo.Main -C "$out" .

cp "$out/obf/a.class" "$fixtures/sample-single.class"

# Plain ZIP without a manifest, to exercise the zip branch.
( cd "$out" && zip -q -r "$fixtures/sample-resources.zip" demo obf )
printf 'name=sample\n' > "$work/example.properties"
zip -q -j "$fixtures/sample-resources.zip" "$work/example.properties"

echo "Wrote:"
ls -l "$fixtures"
